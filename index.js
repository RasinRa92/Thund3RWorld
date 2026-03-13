const { Client, GatewayIntentBits, Collection, REST, Routes } = require("discord.js");
const fs = require("fs");
const path = require("path");
const config = require("./config.json");
const { startStatusUpdater } = require("./utils/statusUpdater");

// This catches errors that would normally close the console
process.on('uncaughtException', (err) => {
    const date = new Date().toLocaleString();
    const logMessage = `[${date}] 🔥 CRITICAL CRASH:\n${err.stack}\n\n`;
    
    console.error(logMessage);
    
    // Write to a file so you can read it even if the console closes
    fs.appendFileSync(path.join(__dirname, 'crash-log.txt'), logMessage);
    
    console.log("⚠️ Crash details saved to crash-log.txt. Press Ctrl+C to exit.");
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on("uncaughtException", (err) => {
    console.error("🔥 Uncaught exception:", err);
    console.error(err.stack);
});

process.on("unhandledRejection", (err) => {
    console.error("🔥 Unhandled rejection:", err);
});


const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.commands = new Collection();

// Load commands
const commandRoot = path.join(__dirname, "commands");

for (const folder of fs.readdirSync(commandRoot)) {
    const folderPath = path.join(commandRoot, folder);

    // skip if it's not a folder (extra safety)
    if (!fs.statSync(folderPath).isDirectory()) continue;

    const files = fs.readdirSync(folderPath).filter((f) => f.endsWith(".js"));

    for (const file of files) {
        const filePath = path.join(folderPath, file);
        const cmd = require(filePath);

        // ✅ Only register proper slash commands
        if (!cmd?.data?.name || typeof cmd.execute !== "function") {
            console.log(`[SKIP] Not a command: ${folder}/${file}`);
            continue;
        }

        client.commands.set(cmd.data.name, cmd);
        console.log(`[LOAD] /${cmd.data.name} (${folder}/${file})`);
    }
}


// Load events
const eventRoot = path.join(__dirname, "events");
for (const file of fs.readdirSync(eventRoot).filter(f => f.endsWith(".js"))) {
    const ev = require(path.join(eventRoot, file));
    if (ev.once) client.once(ev.name, (...args) => ev.execute(...args, client));
    else client.on(ev.name, (...args) => ev.execute(...args, client));
}

// Register slash commands
(async () => {
    const rest = new REST({ version: "10" }).setToken(config.token);
    const body = [...client.commands.values()].map(c => c.data.toJSON());
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body });
    console.log("✅ Slash commands registered");
})().catch(console.error);


client.login(config.token);



