const config = require("../config.json");

async function sendDownAlerts(client, reasonText) {
    if (!config.adminAlert?.enabled) return;

    const alertChannel = await client.channels.fetch(config.adminAlert.alertChannelId).catch(() => null);
    const rolePing = config.adminAlert.pingRoleId ? `<@&${config.adminAlert.pingRoleId}>` : "";

    const message =
        `${rolePing} 🔴 **${config.server.name} is OFFLINE**\n` +
        `${reasonText || ""}`.trim();

    if (alertChannel) await alertChannel.send(message).catch(() => { });

    const ids = Array.isArray(config.adminAlert.dmUserIds) ? config.adminAlert.dmUserIds : [];
    for (const id of ids) {
        const user = await client.users.fetch(id).catch(() => null);
        if (user) await user.send(message).catch(() => { });
    }
}

async function sendUpAlert(client) {
    if (!config.adminAlert?.enabled) return;

    const alertChannel = await client.channels.fetch(config.adminAlert.alertChannelId).catch(() => null);
    const rolePing = config.adminAlert.pingRoleId ? `<@&${config.adminAlert.pingRoleId}>` : "";

    const message = `${rolePing} 🟢 **${config.server.name} is ONLINE**`;

    if (alertChannel) await alertChannel.send(message).catch(() => { });
}

module.exports = { sendDownAlerts, sendUpAlert };
