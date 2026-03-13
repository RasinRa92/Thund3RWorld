const { SlashCommandBuilder } = require("discord.js");
const config = require("../../config.json");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("mcip")
        .setDescription("Show Java + Bedrock connection info"),

    async execute(interaction) {
        await interaction.reply({
            ephemeral: true,
            content:
                `**Java:** \`${config.server.javaAddress}\`\n` +
                `**Bedrock (Geyser):** \`${config.server.bedrockAddress}\``
        });
    }
};
