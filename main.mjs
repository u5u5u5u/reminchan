// main.mjs - Discord Botのメインプログラム

// 必要なライブラリを読み込み
import {
  Client,
  Collection,
  Events,
  GatewayIntentBits,
  MessageFlags,
} from "discord.js";
import dotenv from "dotenv";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// .envファイルから環境変数を読み込み
dotenv.config();

// __dirnameをESモジュールで使用するための設定
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// リマインドファイルのパス
const remindersPath = path.join(__dirname, "reminders.json");

// Discord Botクライアントを作成
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds, // サーバー情報取得
    GatewayIntentBits.GuildMessages, // メッセージ取得
    GatewayIntentBits.MessageContent, // メッセージ内容取得
    GatewayIntentBits.GuildMembers, // メンバー情報取得
  ],
});

// スラッシュコマンドのコレクションを設定
client.commands = new Collection();
const foldersPath = path.join(__dirname, "commands");
const commandFolders = fs.readdirSync(foldersPath);

for (const folder of commandFolders) {
  const commandsPath = path.join(foldersPath, folder);
  const commandFiles = fs
    .readdirSync(commandsPath)
    .filter((file) => file.endsWith(".js"));
  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    // ESモジュールとして動的インポート
    const command = await import(`file://${filePath}`);
    const commandModule = command.default || command;
    if ("data" in commandModule && "execute" in commandModule) {
      client.commands.set(commandModule.data.name, commandModule);
    } else {
      console.log(
        `[WARNING] The command at ${filePath} is missing a required "data" or "execute" property.`
      );
    }
  }
}

// Botが起動完了したときの処理
client.once(Events.ClientReady, (readyClient) => {
  console.log(`🎉 ${readyClient.user.tag} が正常に起動しました！`);
  console.log(`📊 ${client.guilds.cache.size} つのサーバーに参加中`);

  // リマインドチェック機能を開始
  startReminderCheck();
});

// リマインドデータを読み込む
function loadReminders() {
  try {
    if (fs.existsSync(remindersPath)) {
      const data = fs.readFileSync(remindersPath, "utf8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("リマインドデータの読み込みエラー:", error);
  }
  return [];
}

// リマインドデータを保存する
function saveReminders(reminders) {
  try {
    fs.writeFileSync(remindersPath, JSON.stringify(reminders, null, 2), "utf8");
  } catch (error) {
    console.error("リマインドデータの保存エラー:", error);
  }
}

// リマインドをチェックして送信する
async function checkAndSendReminders() {
  const reminders = loadReminders();
  const now = new Date();
  const remainingReminders = [];

  for (const reminder of reminders) {
    const remindDate = new Date(reminder.remindDate);

    // リマインド時刻を過ぎているかチェック
    if (now >= remindDate) {
      try {
        const channel = await client.channels.fetch(reminder.channelId);
        if (channel && channel.isTextBased()) {
          const targetDate = new Date(reminder.targetDate);
          const formatDate = `${targetDate.getFullYear()}年${
            targetDate.getMonth() + 1
          }月${targetDate.getDate()}日`;

          // 複数の担当者に対応（userIdsが配列の場合と、古い形式のuserIdの場合の両方に対応）
          const userIds = reminder.userIds || [reminder.userId];
          const mentions = userIds.map((id) => `<@${id}>`).join(" ");

          await channel.send(
            `🔔 **リマインド**\n${mentions}\n明日（${formatDate}）はよろしくお願いします！\n忘れずに準備してくださいね！`
          );
          console.log(`📬 リマインドを送信しました: ${reminder.id}`);
        }
      } catch (error) {
        console.error(`リマインド送信エラー (${reminder.id}):`, error);
      }
    } else {
      // まだ時刻が来ていないリマインドは残す
      remainingReminders.push(reminder);
    }
  }

  // 送信済みのリマインドを削除して保存
  if (remainingReminders.length !== reminders.length) {
    saveReminders(remainingReminders);
  }
}

// 定期的にリマインドをチェック（1分ごと）
function startReminderCheck() {
  console.log("⏰ リマインドチェック機能を開始しました");
  checkAndSendReminders(); // 起動時に1回実行
  setInterval(checkAndSendReminders, 60000); // 1分ごとにチェック
}

// スラッシュコマンドの処理
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const command = interaction.client.commands.get(interaction.commandName);

  if (!command) {
    console.error(`No command matching ${interaction.commandName} was found.`);
    return;
  }

  try {
    await command.execute(interaction);
  } catch (error) {
    console.error(error);
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({
        content: "There was an error while executing this command!",
        flags: MessageFlags.Ephemeral,
      });
    } else {
      await interaction.reply({
        content: "There was an error while executing this command!",
        flags: MessageFlags.Ephemeral,
      });
    }
  }
});

// メッセージが送信されたときの処理
client.on("messageCreate", (message) => {
  // Bot自身のメッセージは無視
  if (message.author.bot) return; // 「ping」メッセージに反応
  if (message.content.toLowerCase() === "ping") {
    message.reply("🏓 pong!");
    console.log(`📝 ${message.author.tag} が ping コマンドを使用`);
  }
});

// エラーハンドリング
client.on("error", (error) => {
  console.error("❌ Discord クライアントエラー:", error);
});

// プロセス終了時の処理
process.on("SIGINT", () => {
  console.log("🛑 Botを終了しています...");
  client.destroy();
  process.exit(0);
});

// Discord にログイン
if (!process.env.DISCORD_TOKEN) {
  console.error("❌ DISCORD_TOKEN が .env ファイルに設定されていません！");
  process.exit(1);
}

console.log("🔄 Discord に接続中...");
client.login(process.env.DISCORD_TOKEN).catch((error) => {
  console.error("❌ ログインに失敗しました:", error);
  process.exit(1);
});

// Express Webサーバーの設定（Render用）
const app = express();
const port = process.env.PORT || 3000;

// ヘルスチェック用エンドポイント
app.get("/", (req, res) => {
  res.json({
    status: "Bot is running! 🤖",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// サーバー起動
app.listen(port, () => {
  console.log(`🌐 Web サーバーがポート ${port} で起動しました`);
});
