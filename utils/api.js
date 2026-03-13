const fetch = require("isomorphic-fetch");

// Java: https://api.mcsrvstat.us/2/<address>
// Bedrock: https://api.mcsrvstat.us/bedrock/2/<address>
async function getJavaStatus(address) {
    const res = await fetch(`https://api.mcsrvstat.us/2/${encodeURIComponent(address)}`);
    return res.json();
}

async function getBedrockStatus(address) {
    const res = await fetch(`https://api.mcsrvstat.us/bedrock/2/${encodeURIComponent(address)}`);
    return res.json();
}

module.exports = { getJavaStatus, getBedrockStatus };
