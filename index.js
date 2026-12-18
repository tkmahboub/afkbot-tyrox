// Add this at the very top of your file to handle deprecation warnings
process.noDeprecation = true;

require("dotenv").config();
const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, Events, EmbedBuilder, Options, MessageFlags } = require("discord.js");
const mineflayer = require("mineflayer");
const fs = require("fs");
const path = require("path");
const { pathfinder, Movements, goals } = require("mineflayer-pathfinder");
const { GoalNear, GoalBlock, GoalFollow } = goals;
const mcProtocol = require('minecraft-protocol');
const { ping } = require('minecraft-protocol');
const minecraftData = require('minecraft-data');
const allowedHost = process.env.MINECRAFT_HOST?.trim().toLowerCase();
const allowedPort = Number(process.env.MINECRAFT_PORT || 25565);
const allowedGuild = process.env.DISCORD_GUILD_ID?.trim();
if (!process.env.DISCORD_TOKEN || !allowedHost || !/^\d+$/.test(allowedGuild || "") ||
    !Number.isInteger(allowedPort) || allowedPort < 1 || allowedPort > 65535) {
  throw new Error("Set DISCORD_TOKEN, DISCORD_GUILD_ID, MINECRAFT_HOST and a valid MINECRAFT_PORT.");
}

// ======== [ Command Definitions ] ========
const commands = [
  new SlashCommandBuilder()
    .setName("connect")
    .setDescription("🌐 Connect to Minecraft server")
    .addStringOption(opt => opt.setName("ip").setDescription("Server IP").setRequired(true))
    .addIntegerOption(opt => opt.setName("port").setDescription("Server port").setRequired(false))
    .addStringOption(opt => 
      opt.setName("version")
        .setDescription("Minecraft version (or 'auto' for detection)")
        .setRequired(false)
        .addChoices(
          { name: "Auto Detect", value: "auto" },
          { name: "1.8.8", value: "1.8.8" },
          { name: "1.9.4", value: "1.9.4" },
          { name: "1.10.2", value: "1.10.2" },
          { name: "1.11.2", value: "1.11.2" },
          { name: "1.12.2", value: "1.12.2" },
          { name: "1.13.2", value: "1.13.2" },
          { name: "1.14.4", value: "1.14.4" },
          { name: "1.15.2", value: "1.15.2" },
          { name: "1.16.5", value: "1.16.5" },
          { name: "1.17.1", value: "1.17.1" },
          { name: "1.18.2", value: "1.18.2" },
          { name: "1.19.4", value: "1.19.4" },
          { name: "1.20.1", value: "1.20.1" },
          { name: "1.20.4", value: "1.20.4" },
          { name: "1.21.0", value: "1.21.0" },
          { name: "1.21.1", value: "1.21.1" },
          { name: "1.21.2", value: "1.21.2" },
          { name: "1.21.3", value: "1.21.3" },
          { name: "1.21.4", value: "1.21.4" },
          { name: "1.21.5", value: "1.21.5" },
          { name: "1.21.6", value: "1.21.6" },
          { name: "1.21.7", value: "1.21.7" }
        )),
  
  new SlashCommandBuilder()
    .setName("reconnect")
    .setDescription("🔁 Reconnect to last server"),
  
  new SlashCommandBuilder()
    .setName("disconnect")
    .setDescription("⛔ Disconnect bot (no auto-reconnect)"),
  
  new SlashCommandBuilder()
    .setName("status")
    .setDescription("📊 Show bot status and settings"),
  
  new SlashCommandBuilder()
    .setName("say")
    .setDescription("💬 Send message in Minecraft")
    .addStringOption(opt => opt.setName("message").setDescription("Your message").setRequired(true)),
  
  new SlashCommandBuilder()
    .setName("move")
    .setDescription("🧭 Move to coordinates")
    .addNumberOption(opt => opt.setName("x").setDescription("X coordinate").setRequired(true))
    .addNumberOption(opt => opt.setName("y").setDescription("Y coordinate").setRequired(true))
    .addNumberOption(opt => opt.setName("z").setDescription("Z coordinate").setRequired(true)),
  
  new SlashCommandBuilder()
    .setName("follow")
    .setDescription("👣 Follow a player")
    .addStringOption(opt => opt.setName("player").setDescription("Player name").setRequired(true)),
  
  new SlashCommandBuilder()
    .setName("stop")
    .setDescription("🛑 Stop current action")
    .addStringOption(opt => opt.setName("action").setDescription("Action to stop").setRequired(true)
      .addChoices(
        { name: "follow", value: "follow" },
        { name: "escape", value: "escape" }
      )),
  
  new SlashCommandBuilder()
    .setName("help")
    .setDescription("❓ Show command list"),
  
  new SlashCommandBuilder()
    .setName("settings")
    .setDescription("⚙️ Change bot settings")
    .addStringOption(opt => opt.setName("option").setDescription("Setting to change").setRequired(true)
      .addChoices(
        { name: "Promo Messages", value: "promoEnabled" },
        { name: "Alerts", value: "alertsEnabled" },
        { name: "Auto Walk", value: "walkEnabled" },
        { name: "Join Announcement", value: "joinAnnouncement" },
        { name: "Auto Version Detection", value: "autoVersionDetection" }
      ))
    .addBooleanOption(opt => opt.setName("value").setDescription("New value").setRequired(true))
].map(cmd => cmd.toJSON());

// ======== [ Bot Setup ] ========
const client = new Client({ 
  intents: [
    GatewayIntentBits.Guilds
  ],
  rest: {
    timeout: 30000,
    retries: 3,
    rejectOnRateLimit: true
  },
  makeCache: Options.cacheWithLimits({
    MessageManager: 200,
    ReactionManager: 0
  })
});

const bots = new Map();
const CONFIGS_PATH = path.join(__dirname, "configs");

if (!fs.existsSync(CONFIGS_PATH)) {
  fs.mkdirSync(CONFIGS_PATH);
  console.log("📁 Created configs directory");
}

// ======== [ Bot Settings ] ========
const settings = {
  promoEnabled: false,
  alertsEnabled: true,
  escapeEnabled: true,
  walkEnabled: false,
  autoThrowEnabled: false,
  reconnectAttempts: 3,
  keepAliveInterval: 30000,
  keepAliveEnabled: false,
  joinAnnouncement: false,
  autoVersionDetection: true,
  supportedVersions: [
    '1.8.8', '1.9.4', '1.10.2', '1.11.2', '1.12.2',
    '1.13.2', '1.14.4', '1.15.2', '1.16.5', '1.17.1',
    '1.18.2', '1.19.4', '1.20.1', '1.20.4', '1.21.0',
    '1.21.1', '1.21.2', '1.21.3', '1.21.4', '1.21.5',
    '1.21.6', '1.21.7'
  ],
  defaultVersion: '1.20.1',
  defaultPort: 25565
};

// ======== [ Helper Functions ] ========
async function safeInteractionReply(interaction, content, options = {}) {
  try {
    let finalContent = '';
    let finalOptions = { ...options };

    if (finalOptions.ephemeral !== undefined) {
      finalOptions.flags = finalOptions.ephemeral ? MessageFlags.Ephemeral : undefined;
      delete finalOptions.ephemeral;
    }

    if (typeof content === 'string') {
      finalContent = content;
    } else if (content instanceof EmbedBuilder) {
      finalContent = content.data.description || 'Embed content';
    } else if (typeof content === 'object' && content !== null) {
      try {
        finalContent = JSON.stringify(content, null, 2);
      } catch (stringifyError) {
        console.error('Could not stringify content:', stringifyError);
        finalContent = 'An error occurred while processing this response';
      }
    } else if (content !== undefined && content !== null) {
      finalContent = content.toString();
    }

    if (typeof finalContent !== 'string') {
      finalContent = 'Command executed successfully';
    }

    if (interaction.deferred) {
      return await interaction.editReply({ content: finalContent, ...finalOptions });
    } else if (interaction.replied) {
      return await interaction.followUp({ content: finalContent, ...finalOptions });
    } else {
      return await interaction.reply({ content: finalContent, ...finalOptions });
    }
  } catch (err) {
    console.error('Error in safeInteractionReply:', err);
    
    if (err.code === 50027 || err.message.includes('Invalid Webhook Token')) {
      console.warn('Webhook token expired, cannot send message');
      return null;
    }
    
    try {
      if (interaction.deferred || interaction.replied) {
        await interaction.followUp({ content: '❌ An error occurred while processing your command', flags: MessageFlags.Ephemeral });
      } else {
        await interaction.reply({ content: '❌ An error occurred while processing your command', flags: MessageFlags.Ephemeral });
      }
    } catch (fallbackError) {
      console.error('Fallback error handling also failed:', fallbackError);
    }
    
    return null;
  }
}

async function detectServerVersion(ip, port) {
  try {
    const response = await ping({ host: ip, port: port });
    if (response.version?.name) {
      const versionMatch = response.version.name.match(/(\d+\.\d+(\.\d+)?)/);
      if (versionMatch) {
        const detectedVersion = versionMatch[0];
        const supported = settings.supportedVersions.find(v => v === detectedVersion);
        if (supported) return supported;
        
        const majorVersion = detectedVersion.split('.').slice(0, 2).join('.');
        const compatibleVersions = settings.supportedVersions.filter(v => v.startsWith(majorVersion));
        if (compatibleVersions.length > 0) {
          return compatibleVersions[compatibleVersions.length - 1];
        }
      }
    }
    return settings.defaultVersion;
  } catch (err) {
    console.error('Version detection failed:', err);
    return settings.defaultVersion;
  }
}

async function checkBotConnection(bot, interaction) {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      bot.removeListener('login', onLogin);
      resolve(false);
    }, 10000);

    const onLogin = () => {
      clearTimeout(timeout);
      resolve(true);
    };

    bot.once('login', onLogin);

    if (bot.entity) {
      clearTimeout(timeout);
      bot.removeListener('login', onLogin);
      resolve(true);
    }
  });
}

// ======== [ Minecraft Connection Management ] ========
async function autoReconnectBot(guildId, interaction) {
  const configFile = path.join(CONFIGS_PATH, `${guildId}.json`);
  if (fs.existsSync(configFile)) {
    const cfg = JSON.parse(fs.readFileSync(configFile));
    console.log(`🔄 Attempting reconnect to ${cfg.ip}:${cfg.port}`);
    
    try {
      await safeInteractionReply(interaction, "🔌 Reconnecting...");
      await createMinecraftBot(guildId, cfg.ip, cfg.port, cfg.version, interaction);
    } catch (err) {
      console.error('Reconnect failed:', err);
      await safeInteractionReply(interaction, `❌ Failed to reconnect: ${err.message}`);
    }
  }
}

async function createMinecraftBot(guildId, ip, port = settings.defaultPort, version = 'auto', interaction) {
  if (guildId !== allowedGuild || ip?.trim().toLowerCase() !== allowedHost || port !== allowedPort) {
    await safeInteractionReply(interaction, "This destination is not configured by the operator.", { ephemeral: true });
    return null;
  }
  ip = allowedHost;
  try {
    if (settings.autoVersionDetection && (!version || version === 'auto')) {
      version = await detectServerVersion(ip, port);
      console.log(`🔍 Auto-detected version: ${version}`);
      
      if (interaction && !interaction.replied) {
        await safeInteractionReply(interaction, `🔍 Auto-detected server version: ${version}`);
      }
    }

    const isSupported = settings.supportedVersions.includes(version) || 
                       settings.autoVersionDetection;

    if (!isSupported) {
      const errorMsg = `⚠️ Server version '${version}' is not officially supported. ` +
                     `Latest supported version is '${settings.supportedVersions[settings.supportedVersions.length - 1]}'. ` +
                     `Attempting to connect with the closest compatible version...`;
      
      if (interaction && !interaction.replied) {
        await safeInteractionReply(interaction, errorMsg);
      }

      // Find the closest compatible version
      const majorVersion = version.split('.').slice(0, 2).join('.');
      const compatibleVersion = settings.supportedVersions.find(v => v.startsWith(majorVersion)) || 
                               settings.supportedVersions[settings.supportedVersions.length - 1];
      
      version = compatibleVersion;
    }

    console.log(`⚡ Connecting to ${ip}:${port} (v${version})`);
    
    const botOptions = {
      host: ip,
      port: port,
      username: "TyroxBot",
      version: version,
      auth: 'offline',
      checkTimeoutInterval: 30000,
      hideErrors: false,
      skipValidation: true,
      forceProtocolVersion: version === '1.21.5' ? 766 : 
                          version === '1.21.6' ? 767 : 
                          version === '1.21.7' ? 768 : undefined
    };

    const bot = mineflayer.createBot(botOptions);
    
    const isConnected = await checkBotConnection(bot, interaction);
    
    if (!isConnected) {
      bot.end();
      throw new Error('Failed to establish connection within 10 seconds');
    }

    bot._guildId = guildId;
    bot._interaction = interaction;
    bot._reconnectAttempts = 0;
    bot._server = { ip, port, version };
    bot._disconnectRequested = false;

    const configFile = path.join(CONFIGS_PATH, `${guildId}.json`);
    fs.writeFileSync(configFile, JSON.stringify({
      ip, port, version,
      lastConnect: new Date().toISOString()
    }, null, 2));

    bot.on('end', (reason) => {
      console.log(`🔌 Disconnected: ${reason}`);
      
      const sendAlert = async () => {
        if (settings.alertsEnabled && bot._interaction) {
          if (reason.includes('socketClosed')) {
            await safeInteractionReply(bot._interaction, `⚠️ Connection terminated: Server closed the connection`);
          } else {
            await safeInteractionReply(bot._interaction, `⚠️ Connection lost: ${reason}`);
          }
        }
      };
      
      sendAlert();
      
      // Only attempt reconnect if disconnect wasn't requested
      if (!bot._disconnectRequested && bot._reconnectAttempts < settings.reconnectAttempts) {
        bot._reconnectAttempts++;
        console.log(`🔄 Reconnect attempt ${bot._reconnectAttempts}/${settings.reconnectAttempts}`);
        setTimeout(() => autoReconnectBot(guildId, interaction), 5000);
      } else {
        bots.delete(guildId);
      }
    });

    bot.on('error', (err) => {
      if (err.message.includes('incorrect protocol') || err.message.includes('not supported')) {
        const versionError = err.message.match(/version ([\d.]+), you are using version ([\d.]+)/) ||
                            err.message.match(/Server version '([\d.]+)' is not supported/);
        
        if (versionError && interaction) {
          safeInteractionReply(interaction, {
            content: `⚠️ Version mismatch! Server is ${versionError[1]}, trying to reconnect with similar version...`
          });
          
          const majorVersion = versionError[1].split('.').slice(0, 2).join('.');
          const compatibleVersion = settings.supportedVersions.find(v => v.startsWith(majorVersion)) || 
                                   settings.supportedVersions[settings.supportedVersions.length - 1];
          
          bot._server.version = compatibleVersion;
          const configFile = path.join(CONFIGS_PATH, `${guildId}.json`);
          if (fs.existsSync(configFile)) {
            const cfg = JSON.parse(fs.readFileSync(configFile));
            cfg.version = compatibleVersion;
            fs.writeFileSync(configFile, JSON.stringify(cfg, null, 2));
          }
          
          if (bot._reconnectAttempts < settings.reconnectAttempts) {
            bot._reconnectAttempts++;
            setTimeout(() => createMinecraftBot(guildId, ip, port, compatibleVersion, interaction), 3000);
          }
        }
      }
      console.error('⚠️ Bot error:', err);
    });

    await setupBotEvents(bot, interaction);
    bots.set(guildId, bot);
    return bot;
  } catch (err) {
    console.error('❌ Bot creation failed:', err);
    if (interaction) {
      let errorMsg = `⚠️ Connection error: ${err.message}`;
      if (err.message.includes('not supported')) {
        errorMsg += '\n\n🔍 Trying to connect with a compatible version...';
        const majorVersion = (err.message.match(/Server version '([\d.]+)'/) || [])[1]?.split('.').slice(0, 2).join('.');
        const compatibleVersion = majorVersion ? 
          settings.supportedVersions.find(v => v.startsWith(majorVersion)) || 
          settings.supportedVersions[settings.supportedVersions.length - 1] : 
          settings.defaultVersion;
        
        setTimeout(() => createMinecraftBot(guildId, ip, port, compatibleVersion, interaction), 3000);
      }
      await safeInteractionReply(interaction, errorMsg);
    }
    return null;
  }
}

// ======== [ Minecraft Bot Events ] ========
async function setupBotEvents(bot, interaction) {
  let isFollowing = false;
  let isEscaping = false;
  let lastActivity = Date.now();

  bot.once('login', async () => {
    console.log('✅ Minecraft bot logged in successfully');
    bot.loadPlugin(pathfinder);
    const mcData = require('minecraft-data')(bot.version);
    const movements = new Movements(bot, mcData);
    bot.pathfinder.setMovements(movements);
    
    if (settings.joinAnnouncement) {
      const joinMessage = `🎮 TyroxBot has joined the server!\n` +
                         `🔗 IP: ${bot._server.ip}:${bot._server.port}\n` +
                         `📌 Version: ${bot.version}`;
      
      bot.chat("Hello everyone! TyroxBot is here to help!");
      
      if (interaction) {
        await safeInteractionReply(interaction, joinMessage);
      }
    } else if (interaction) {
      await safeInteractionReply(interaction, `✅ Successfully connected to ${bot._server.ip}:${bot._server.port} (v${bot.version})`);
    }

    if (settings.promoEnabled) {
      sendPromoMessage(bot);
      setInterval(() => {
        if (settings.promoEnabled && bot.entity) {
          sendPromoMessage(bot);
        }
      }, 15 * 60 * 1000);
    }
  });

  bot.on('death', () => {
    if (settings.alertsEnabled && interaction) {
      safeInteractionReply(interaction, '💀 Bot has died! Respawning...');
    }
  });

  setInterval(() => {
    if (!bot || !bot.entity || !bot.pathfinder || !settings.walkEnabled) return;
    if (Date.now() - lastActivity > 10000 && !isFollowing && !isEscaping) {
      const dx = Math.floor(Math.random() * 10 - 5);
      const dz = Math.floor(Math.random() * 10 - 5);
      const target = bot.entity.position.offset(dx, 0, dz);
      bot.pathfinder.setGoal(new GoalNear(target.x, target.y, target.z, 1));
      lastActivity = Date.now();
    }
  }, 5000);

  bot.on('physicsTick', () => {
    if (!settings.escapeEnabled || !bot.entity || !bot.pathfinder) return;
    
    const mob = Object.values(bot.entities).find(e => 
      e.type === 'mob' && e.position.distanceTo(bot.entity.position) < 8
    );
    
    if (mob) {
      isEscaping = true;
      settings.walkEnabled = false;
      const dx = bot.entity.position.x - mob.position.x;
      const dz = bot.entity.position.z - mob.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const away = bot.entity.position.offset(dx / dist * 5, 0, dz / dist * 5);
      bot.pathfinder.setGoal(new GoalNear(away.x, away.y, away.z, 1));
      lastActivity = Date.now();
    } else if (isEscaping) {
      isEscaping = false;
      settings.walkEnabled = true;
      if (interaction) {
        safeInteractionReply(interaction, "🛡️ No more mobs nearby, resuming normal activities");
      }
    }
  });

  bot.on('spawn', () => {
    bot.on('playerCollect', (collector) => {
      if (!settings.autoThrowEnabled || collector.username !== bot.username) return;
      setTimeout(() => {
        const items = bot.inventory.items();
        for (const item of items) {
          bot.tossStack(item).catch(console.error);
        }
      }, 500);
    });
  });

  bot.on('playerJoined', (player) => {
    if (settings.alertsEnabled) {
      bot.chat(`Welcome ${player.username} to the server!`);
    }
  });

  bot.on('playerLeft', (player) => {
    if (settings.alertsEnabled) {
      bot.chat(`Goodbye ${player.username}! See you next time!`);
    }
  });

  bot.on('chat', (username, message) => {
    if (username === bot.username) return;
    console.log(`💬 ${username}: ${message}`);
  });

  return bot;
}

function sendPromoMessage(bot) {
  bot.chat('🌟 Subscribe to Tyrox: https://www.youtube.com/@Tyrox0');
}

// ======== [ Discord Bot Events ] ========
client.once(Events.ClientReady, async () => {
  console.log(`🤖 ${client.user.tag} is online and ready!`);
  
  try {
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
    console.log('⌛ Registering slash commands...');
    await rest.put(
      Routes.applicationGuildCommands(client.user.id, allowedGuild),
      { body: commands }
    );
    console.log('✅ Slash commands registered successfully!');
  } catch (error) {
    console.error('❌ Failed to register commands:', error);
  }

  if (settings.keepAliveEnabled) {
    setInterval(() => {
      console.log('💓 Bot is alive and healthy');
    }, settings.keepAliveInterval);
  }
});

client.on(Events.ShardDisconnect, (event) => {
  console.error(`⚠️ Disconnected: ${event.reason}`);
  setTimeout(() => {
    client.login(process.env.DISCORD_TOKEN).catch(err => {
      console.error('❌ Reconnect failed:', err);
    });
  }, 10000);
});

// ======== [ Command Handling ] ========
client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.guildId !== allowedGuild || !interaction.memberPermissions?.has("ManageGuild")) {
    await safeInteractionReply(interaction, "Manage Server permission is required.", { ephemeral: true });
    return;
  }

  const guildId = interaction.guildId;
  const configFile = path.join(CONFIGS_PATH, `${guildId}.json`);
  let bot = bots.get(guildId);

  try {
    if (interaction.commandName === "connect") {
      const ip = interaction.options.getString("ip");
      const port = interaction.options.getInteger("port") || settings.defaultPort;
      const version = interaction.options.getString("version") || 'auto';
      
      await safeInteractionReply(interaction, "🔌 Connecting to Minecraft server...");
      const newBot = await createMinecraftBot(guildId, ip, port, version, interaction);
      if (newBot) {
        await safeInteractionReply(interaction, `✅ Successfully connected to ${ip}:${port}`);
      }
    }
    else if (interaction.commandName === "reconnect") {
      if (!fs.existsSync(configFile)) {
        return await safeInteractionReply(interaction, "❌ No previous connection found");
      }
      await safeInteractionReply(interaction, "🔁 Reconnecting...");
      await autoReconnectBot(guildId, interaction);
    }
    else if (interaction.commandName === "disconnect" && bot) {
      bot._disconnectRequested = true;
      bot.chat("Goodbye everyone! Bot is disconnecting...");
      bot.end();
      bots.delete(guildId);
      await safeInteractionReply(interaction, "⛔ Bot disconnected successfully (no auto-reconnect)");
    }
    else if (interaction.commandName === "status") {
      let botStatus = "🔴 Not connected";
      if (bot?.entity) {
        botStatus = `🟢 Connected to ${bot._server.ip}:${bot._server.port}\n` +
                   `📌 Version: ${bot.version}\n` +
                   `📍 Position: ${Math.round(bot.entity.position.x)}, ${Math.round(bot.entity.position.y)}, ${Math.round(bot.entity.position.z)}`;
      }
      
      const statusMessage = 
        `📢 Promo: ${settings.promoEnabled ? "ON" : "OFF"}\n` +
        `🔔 Alerts: ${settings.alertsEnabled ? "ON" : "OFF"}\n` +
        `🏃 Auto-walk: ${settings.walkEnabled ? "ON" : "OFF"}\n` +
        `🎤 Join Announce: ${settings.joinAnnouncement ? "ON" : "OFF"}\n` +
        `🔍 Auto Version: ${settings.autoVersionDetection ? "ON" : "OFF"}`;
      
      await safeInteractionReply(interaction, `=== Bot Status ===\n${statusMessage}\n\n${botStatus}`);
    }
    else if (interaction.commandName === "say" && bot) {
      const message = interaction.options.getString("message");
      if (message.trimStart().startsWith("/")) {
        return await safeInteractionReply(interaction, "Use plain chat messages only.", { ephemeral: true });
      }
      bot.chat(message);
      await safeInteractionReply(interaction, `💬 Sent message: "${message}"`);
    }
    else if (interaction.commandName === "move" && bot) {
      const x = interaction.options.getNumber("x");
      const y = interaction.options.getNumber("y");
      const z = interaction.options.getNumber("z");
      
      bot.pathfinder.setGoal(new GoalBlock(x, y, z));
      await safeInteractionReply(interaction, `🧭 Moving to ${x}, ${y}, ${z}`);
    }
    else if (interaction.commandName === "follow" && bot) {
      const player = interaction.options.getString("player");
      const target = bot.players[player]?.entity;
      
      if (target) {
        bot.pathfinder.setGoal(new GoalFollow(target, 3), true);
        await safeInteractionReply(interaction, `👣 Following ${player}`);
      } else {
        await safeInteractionReply(interaction, `❌ Player ${player} not found`);
      }
    }
    else if (interaction.commandName === "stop" && bot) {
      const action = interaction.options.getString("action");
      
      if (action === "follow") {
        bot.pathfinder.setGoal(null);
        await safeInteractionReply(interaction, "🛑 Stopped following");
      } else if (action === "escape") {
        settings.escapeEnabled = false;
        await safeInteractionReply(interaction, "🛑 Disabled escape mode");
      }
    }
    else if (interaction.commandName === "help") {
      const commandList = commands.map(cmd => {
        return `/${cmd.name}: ${cmd.description}`;
      }).join("\n");
      
      await safeInteractionReply(interaction, `=== TyroxBot Help ===\n${commandList}`);
    }
    else if (interaction.commandName === "settings") {
      const option = interaction.options.getString("option");
      const value = interaction.options.getBoolean("value");
      
      if (settings.hasOwnProperty(option)) {
        settings[option] = value;
        await safeInteractionReply(interaction, `⚙️ Setting ${option} changed to ${value}`);
      } else {
        await safeInteractionReply(interaction, `❌ Unknown setting: ${option}`);
      }
    }
    else {
      await safeInteractionReply(interaction, "❌ Command not recognized or bot is not connected");
    }
  } catch (err) {
    console.error('⚠️ Command error:', err);
    if (err.code === 50027 || err.message.includes('Invalid Webhook Token')) {
      console.warn('Webhook token expired, trying alternative response');
      try {
        if (interaction.deferred) {
          await interaction.editReply({ content: '❌ An error occurred (please try again)' });
        } else {
          await interaction.reply({ content: '❌ An error occurred (please try again)', flags: MessageFlags.Ephemeral });
        }
      } catch (secondaryError) {
        console.error('Secondary response failed:', secondaryError);
      }
    } else {
      await safeInteractionReply(interaction, `❌ An error occurred: ${err.message}`);
    }
  }
});

// ======== [ Startup ] ========
client.login(process.env.DISCORD_TOKEN)
  .then(() => console.log('🔗 Connected to Discord Gateway'))
  .catch(err => {
    console.error('❌ Login failed:', err);
    process.exit(1);
  });

// ======== [ Error Handling ] ========
process.on('unhandledRejection', (err) => {
  console.error('⚠️ Unhandled rejection:', err);
});

process.on('uncaughtException', (err) => {
  console.error('🔥 Uncaught exception:', err);
});
