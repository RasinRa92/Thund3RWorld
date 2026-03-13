const config = require("../config.json");

function buildStatusEmbed({ java, bedrock }) {
    const serverName = config.server.name;

    const javaOnline = !!java?.online;
    const bedrockOnline = !!bedrock?.online;

    const javaPlayersOnline = java?.players?.online ?? 0;
    const javaPlayersMax = java?.players?.max ?? 0;
    const javaList = Array.isArray(java?.players?.list) && java.players.list.length
        ? java.players.list.join(", ")
        : "No players";

    const bedrockPlayersOnline = bedrock?.players?.online ?? 0;
    const bedrockPlayersMax = bedrock?.players?.max ?? 0;

    const color = (javaOnline || bedrockOnline) ? 0x2ecc71 : 0xe74c3c;

    return {
        embeds: [
            {
                title: `⛏️ ${serverName} — Live Status`,
                color,
                description: `Updates every **${config.updateIntervalSeconds}s**`,
                fields: [
                    {
                        name: "Java",
                        value: [
                            `**Address:** \`${config.server.javaAddress}\``,
                            `**Status:** ${javaOnline ? "🟢 Online" : "🔴 Offline"}`,
                            `**Players:** ${javaPlayersOnline}/${javaPlayersMax}`,
                            `**List:** ${javaList}`,
                            java?.version ? `**Version:** ${java.version}` : null
                        ].filter(Boolean).join("\n")
                    },
                    {
                        name: "Bedrock (Geyser)",
                        value: [
                            `**Address:** \`${config.server.bedrockAddress}\``,
                            `**Status:** ${bedrockOnline ? "🟢 Online" : "🔴 Offline"}`,
                            `**Players:** ${bedrockPlayersOnline}/${bedrockPlayersMax}`
                        ].join("\n")
                    }
                ],
                footer: { text: "Thund3RWorld Bot • Live updater" },
                timestamp: new Date().toISOString()
            }
        ]
    };
}

module.exports = { buildStatusEmbed };
