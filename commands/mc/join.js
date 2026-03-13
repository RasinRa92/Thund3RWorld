const {
    SlashCommandBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");
const config = require("../../config.json");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("mcjoin")
        .setDescription("Join info with buttons (Java + Bedrock)"),

    async execute(interaction) {
        const embed = {
            title: `🔗 Join ${config.server.name}`,
            description: "Choose your platform below. The bot will send the correct info.",
            color: 0x3498db,
            fields: [
                { name: "Java Address", value: `\`${config.server.javaAddress}\`` },
                { name: "Bedrock (Geyser)", value: `\`${config.server.bedrockAddress}\`` }
            ],
            footer: { text: "Tip: Bedrock players must add server with IP + Port." }
        };

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId("mcjoin_java")
                .setLabel("Java (PC)")
                .setStyle(ButtonStyle.Primary),

            new ButtonBuilder()
                .setCustomId("mcjoin_bedrock")
                .setLabel("Bedrock (Mobile/Console)")
                .setStyle(ButtonStyle.Success),

            new ButtonBuilder()
                .setCustomId("mcjoin_troubleshoot")
                .setLabel("Troubleshoot")
                .setStyle(ButtonStyle.Secondary)
        );

        await interaction.reply({ embeds: [embed], components: [row] });
    }
};
