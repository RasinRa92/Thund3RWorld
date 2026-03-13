const { Events } = require('discord.js');
const config = require("../config.json");

module.exports = {
    name: Events.InteractionCreate,
    async execute(interaction) {
        // --- 1. HANDLE SLASH COMMANDS ---
        if (interaction.isChatInputCommand()) {
            const command = interaction.client.commands.get(interaction.commandName);

            if (!command) {
                console.error(`No command matching ${interaction.commandName} was found.`);
                return;
            }

            try {
                await command.execute(interaction);
            } catch (error) {
                console.error('🔥 Error during command execution:', error);
                const errorMessage = { content: 'There was an error while executing this command!', ephemeral: true };

                // Handle error reporting based on interaction state
                if (interaction.deferred || interaction.replied) {
                    await interaction.followUp(errorMessage).catch(() => {});
                } else {
                    await interaction.reply(errorMessage).catch(() => {});
                }
            }
            return; // Exit after handling command
        }

        // --- 2. HANDLE BUTTONS ---
        if (interaction.isButton()) {
            try {
                // Java Join Info
                if (interaction.customId === "mcjoin_java") {
                    return await interaction.reply({
                        ephemeral: true,
                        content: `🖥️ **Java (PC) Join Info**\n` +
                                 `Server Address: \`${config.server.javaAddress}\`\n\n` +
                                 `Minecraft → Multiplayer → Add Server → paste the address.`
                    });
                }

                // Bedrock Join Info
                if (interaction.customId === "mcjoin_bedrock") {
                    const [ip, portRaw] = String(config.server.bedrockAddress).split(":");
                    const port = portRaw || "19132";

                    return await interaction.reply({
                        ephemeral: true,
                        content: `📱 **Bedrock (Geyser) Join Info**\n` +
                                 `IP: \`${ip}\`\nPort: \`${port}\`\n\n` +
                                 `Minecraft Bedrock → Servers → Add Server → enter IP + Port.`
                    });
                }

                // Troubleshooting Info
                if (interaction.customId === "mcjoin_troubleshoot") {
                    return await interaction.reply({
                        ephemeral: true,
                        content: `🛠️ **Troubleshooting**\n` +
                                 `• Make sure the server is **started** on Aternos.\n` +
                                 `• Bedrock players: confirm you’re using **Geyser** and the correct **port**.\n` +
                                 `• If Java can join but Bedrock can’t: check Geyser config + firewall.\n` +
                                 `• If nobody can join: it’s likely offline or queued on Aternos.`
                    });
                }

                // Fallback for unknown buttons
                return await interaction.reply({ content: "Unknown button clicked.", ephemeral: true });

            } catch (error) {
                console.error('❌ Button Interaction Error:', error);
                const buttonError = { content: "❌ There was an error processing this button.", ephemeral: true };
                
                if (interaction.deferred || interaction.replied) {
                    await interaction.followUp(buttonError).catch(() => {});
                } else {
                    await interaction.reply(buttonError).catch(() => {});
                }
            }
        }
    },
};