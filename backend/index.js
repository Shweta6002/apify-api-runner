
const express = require("express");
const bodyParser = require("body-parser");
const axios = require("axios");
const app = express();
const PORT = 3000;

app.use(express.json());

app.use(bodyParser.json());
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Content-Type");
    next();
});

app.post("/actors", async (req, res) => {
    try {
        console.log("Received body:", req.body);
        const { apiKey } = req.body;
        const response = await axios.get("https://api.apify.com/v2/acts?token=" + apiKey);
        const actors = response.data.data.items.map(a => ({
            actorId: a.id,
            name: a.name
        }));
        res.json({ actors });
    } catch (error) {
        res.status(500).json({ error: error.toString() });
    }
});

app.post("/schema", async (req, res) => {
    try {
        const { apiKey, actorId } = req.body;

        // Build URL for OpenAPI schema
        const url = `https://api.apify.com/v2/acts/${actorId}/builds/default/openapi.json?token=${apiKey}`;

        const response = await axios.get(url);
        const openapi = response.data;
        console.log(openapi, "openapi>>>>>>>>>>>>")
        // In OpenAPI spec, inputs are usually under:
        // openapi.paths['/run-sync'].post.requestBody.content['application/json'].schema.properties
        // or similar, depending on the actor

        // Example path to input schema (adjust if needed)
        const inputSchema =
            openapi.components?.schemas?.inputSchema?.properties;

        if (!inputSchema) {
            return res.status(404).json({ error: "Input schema not found in OpenAPI spec" });
        }

        res.json({ inputSchema });
    } catch (error) {
        res.status(500).json({ error: error.toString() });
    }
});



app.post("/run", async (req, res) => {
    try {
        const { apiKey, actorId, input } = req.body;
        console.log("Running actor:", actorId, "with input:", JSON.stringify(input, null, 2));

        const runResponse = await axios.post(
            `https://api.apify.com/v2/acts/${actorId}/runs?token=${apiKey}`,
            { ...input } // Ensure input is not stringified here
        );

        const runId = runResponse.data.data.id;
        const consoleUrl = runResponse.data.data.consoleUrl;
        console.log("Run ID:", runId);
        console.log("Console URL:", consoleUrl);

        // Poll for completion
        let finished = false, result;
        while (!finished) {
            const statusRes = await axios.get(`https://api.apify.com/v2/actor-runs/${runId}?token=${apiKey}`);
            const data = statusRes.data.data;

            console.log("Status:", data.status);
            if (data.status === "SUCCEEDED") {
                finished = true;
                result = data;
            } else if (data.status === "FAILED") {
                finished = true;
                result = {
                    error: "Actor failed",
                    statusMessage: data.statusMessage,
                    consoleUrl
                };
            } else {
                await new Promise(r => setTimeout(r, 2000));
            }
        }

        return res.json(result);
    } catch (err) {
        console.error("Run error:", err.response?.data || err.message);
        return res.status(500).json({ error: err.toString(), details: err.response?.data });
    }
});

app.listen(PORT, () => {
    console.log("Server running on port", PORT);
});
