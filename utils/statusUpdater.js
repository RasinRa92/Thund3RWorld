// Status Updater for Aternos (Java)
// npm i minecraft-server-util discord.js

const { EmbedBuilder } = require("discord.js");
const util = require("minecraft-server-util");

// ====== CONFIG ======
const STATUS_CHANNEL_ID = "1465453554390274299"; // your #status channel
const HOST = "Thund3RWorld.aternos.me";
const PORT = 48103;

const UPDATE_EVERY_MS = 60_000; // 60 seconds (safe)
// ====================

let statusMessageId = null;

/**
 * Build a clean status embed by pinging the server.
 * Works on Aternos as long as HOST+PORT are correct.
 */
async function buildStatusEmbed() {
    try {
        // util.status() is the modern "Java ping" (1.7+)
        const res = await util.status(HOST, PORT, { timeout: 8000 });

        const online = res.players?.online ?? 0;
        const max = res.players?.max ?? 0;

        // Clean MOTD (handles arrays sometimes)
        const motdClean =
            Array.isArray(res.motd?.clean) ? res.motd.clean.join("\n") : (res.motd?.clean || "");

        const version = res.version?.name ?? "Unknown";

        return new EmbedBuilder()
            .setTitle("🟢 Thund3RWorld Status")
            .setDescription(motdClean || "Server is online.")
            .addFields(
                { name: "Players", value: `**${online}** / ${max}`, inline: true },
                { name: "Version", value: version, inline: true },
                { name: "Address", value: `\`${HOST}:${PORT}\``, inline: false }
            )
            .setFooter({ text: "Auto-updated" })
            .setTimestamp(new Date());
    } catch (err) {
        return new EmbedBuilder()
            .setTitle("🔴 Thund3RWorld Status")
            .setDescription("Server is offline or unreachable (Aternos sleeping / stopped).")
            .addFields(
                { name: "Address", value: `\`${HOST}:${PORT}\``, inline: false },
                { name: "Tip", value: "If Aternos is stopped, start it and wait ~10–30s.", inline: false }
            )
            .setFooter({ text: "Auto-updated" })
            .setTimestamp(new Date());
    }
}

/**
 * Create or edit ONE status message in the status channel.
 * This avoids spam.
 */
async function upsertStatusMessage(client) {
    const channel = await client.channels.fetch(STATUS_CHANNEL_ID).catch(() => null);
    if (!channel) return;

    const embed = await buildStatusEmbed();

    // If we already have a message ID, try editing it
    if (statusMessageId) {
        try {
            const msg = await channel.messages.fetch(statusMessageId);
            await msg.edit({ embeds: [embed] });
            return;
        } catch {
            // message deleted or fetch failed — recreate
            statusMessageId = null;
        }
    }

    // Create new status message
    const sent = await channel.send({ embeds: [embed] });
    statusMessageId = sent.id;
}

/**
 * Call this once in your bot when it's ready.
 */
function startStatusUpdater(client) {
    // Run immediately then loop
    upsertStatusMessage(client);
    setInterval(() => upsertStatusMessage(client), UPDATE_EVERY_MS);
}

module.exports = { startStatusUpdater };
