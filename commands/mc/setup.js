const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");
const fs = require("fs");
const path = require("path");
const config = require("../../config.json");

const dataFile = path.join(__dirname, "..", "..", "data", "statusMessage.json");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("mcsetup")
        .setDescription("Create + pin the live status message in the status channel")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        const channel = await interaction.client.channels.fetch(config.statusChannelId);
        const msg = await channel.send("⏳ Creating live status message...");
        await msg.pin().catch(() => { });

        fs.mkdirSync(path.dirname(dataFile), { recursive: true });
        fs.writeFileSync(dataFile, JSON.stringify({ messageId: msg.id }, null, 2));

        await interaction.reply({ content: `✅ Done. Pinned live status message: ${msg.url}`, ephemeral: true });
    }
};
