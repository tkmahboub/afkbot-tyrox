# AFKBOT TYROX

A Node.js bot that connects Discord slash commands to a Minecraft Java Edition client. It uses discord.js, Mineflayer, and Mineflayer Pathfinder for session management, navigation, and status reporting.

![Command flow from Discord to the configured Minecraft server](command-flow.svg)

| Commands | Purpose |
| --- | --- |
| `/connect`, `/reconnect`, `/disconnect` | Manage the connection to the configured endpoint |
| `/move`, `/follow`, `/stop` | Control navigation |
| `/say` | Send plain in-game chat |
| `/status`, `/settings`, `/help` | Inspect or configure the bot |

## Run locally

1. Install Node.js 22 or later and run `npm ci`.
2. Copy `.env.example` to `.env`, then set your Discord bot token, Discord server ID, and approved Minecraft endpoint.
3. Add the bot to the configured Discord server with slash-command access. Operators need Manage Server permission.
4. Run `npm start` and use `/connect` with the configured endpoint.

The Minecraft client uses offline authentication. Use it with a private test server you operate and configure for this connection mode. Confirm the server and host allow automation.

`npm run check` validates JavaScript syntax. Live integration requires a Discord application and Minecraft server.
