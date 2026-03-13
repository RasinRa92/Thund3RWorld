const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const { startBuild } = require("../../utils/schematicBuilder");
const { stopAllBuilders, handoverToBuilder } = require("../../utils/mcBot");
const Vec3 = require("vec3");
const path = require("path");
const config = require("../../config.json");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("build")
        .setDescription("Manage schematic building and bot handovers")
        .addSubcommand(sub =>
            sub.setName("start")
                .setDescription("Handover to builder and start a build")
                .addStringOption(o => o.setName("name").setDescription("Schematic filename").setRequired(true))
                .addIntegerOption(o => o.setName("x").setDescription("World X coordinate").setRequired(true))
                .addIntegerOption(o => o.setName("y").setDescription("World Y coordinate").setRequired(true))
                .addIntegerOption(o => o.setName("z").setDescription("World Z coordinate").setRequired(true))
                .addIntegerOption(o => o.setName("rotate").setDescription("Rotation: 0, 90, 180, or 270"))
        )
        .addSubcommand(sub =>
            sub.setName("stop")
                .setDescription("Cancel current build and disconnect builders")
        ),

    async execute(interaction) {

        
        // 1. Permission Check - Must happen before deferReply
        if (!config.authorizedUsers.includes(interaction.user.id)) {
            return interaction.reply({ 
                content: "❌ You are not authorized to use this command.", 
                ephemeral: true 
            });
        }

        await interaction.deferReply();
        
        const user = interaction.user;
        const sub = interaction.options.getSubcommand();

        // --- STOP SUBCOMMAND ---
        if (sub === "stop") {
            stopAllBuilders();
            return interaction.editReply("🛑 Builders disconnected and build stopped.");
        }

        // --- START SUBCOMMAND ---
        const name = interaction.options.getString("name");
        const x = interaction.options.getInteger("x");
        const y = interaction.options.getInteger("y");
        const z = interaction.options.getInteger("z");
        const rotation = interaction.options.getInteger("rotate") || 0;
        const coords = new Vec3(x, y, z);
        const schemPath = path.join(__dirname, "../../schematics", `${name}.schem`);

        try {
            // Step A: Perform the Handover
            await interaction.editReply("🔄 Switching Roamer out for the Builder... please wait 15 seconds.");

            const builderName = config.McBot.builderBots && config.McBot.builderBots[0];
            if (!builderName) {
                throw new Error("Could not find a builder in 'builderBots'. Check your config.json.");
            }

            await handoverToBuilder(builderName);

            // Safety Buffer
            await new Promise(res => setTimeout(res, 2000));

            // Step B: Start the Build
            await interaction.editReply(`🏗️ Handover complete. Connecting to server for **${name}**...`);
            
            const mcBotManager = require("../../utils/mcBot");
            const job = await startBuild(schemPath, coords, rotation, mcBotManager, user);

            // 2. Success Feedback (Embed + DM)
            const embed = new EmbedBuilder()
                .setTitle("🚀 Building Started")
                .setDescription(`Successfully loaded **${name}**.\nPlacing **${job.total}** blocks at \`${x}, ${y}, ${z}\`.`)
                .addFields({ name: "Rotation", value: `${rotation}°`, inline: true })
                .setColor("Green")
                .setTimestamp();

            await interaction.editReply({ content: "🏗️ Build initiated. Check your DMs for updates!", embeds: [embed] });
            
            // Send the DM
            await user.send(`✅ Build started for **${name}**! I will notify you here of any issues.`)
                .catch(() => console.log(`Could not DM user ${user.id}. They might have DMs disabled.`));

        } catch (err) {
            console.error(err);
            // Notify via interaction and DM if there was an error
            await interaction.editReply(`❌ **Error:** ${err.message}`);
            await user.send(`❌ **Build error for ${name}:** ${err.message}`)
                .catch(() => {});
        }
    }
};