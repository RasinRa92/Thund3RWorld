const { SlashCommandBuilder } = require("discord.js");
const config = require("../../config.json");
const { getJavaStatus } = require("../../utils/api");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("mcplayers")
        .setDescription("Show Java player list (if available)"),

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });
        const java = await getJavaStatus(config.server.javaAddress);

        if (!java?.online) return interaction.editReply("🔴 Java server is offline.");
        const list = Array.isArray(java?.players?.list) ? java.players.list : [];
        if (!list.length) return interaction.editReply("👥 No players online (or player list not available).");

        return interaction.editReply(`👥 **Online Players (${list.length}):**\n${list.map(p => `• ${p}`).join("\n")}`);
    }
};
