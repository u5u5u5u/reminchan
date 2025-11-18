import { SlashCommandBuilder } from "discord.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const remindersPath = path.join(__dirname, "../../reminders.json");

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

export default {
  data: new SlashCommandBuilder()
    .setName("remind")
    .setDescription(
      "指定した日付の前日18時に担当者をメンションしてリマインドします"
    )
    .addStringOption((option) =>
      option
        .setName("実施日")
        .setDescription("実施日（例: 2025-11-20 または 11/20）")
        .setRequired(true)
    )
    .addUserOption((option) =>
      option
        .setName("担当者")
        .setDescription("リマインドする担当者")
        .setRequired(true)
    ),
  async execute(interaction) {
    const dateString = interaction.options.getString("実施日");
    const user = interaction.options.getUser("担当者");

    // 日付のパース
    let targetDate;
    try {
      // YYYY-MM-DD または MM/DD 形式に対応
      if (dateString.includes("-")) {
        targetDate = new Date(dateString);
      } else if (dateString.includes("/")) {
        const [month, day] = dateString.split("/");
        const currentYear = new Date().getFullYear();
        targetDate = new Date(currentYear, parseInt(month) - 1, parseInt(day));
      } else {
        throw new Error("無効な日付形式");
      }

      if (isNaN(targetDate.getTime())) {
        throw new Error("無効な日付");
      }
    } catch (error) {
      await interaction.reply({
        content:
          "❌ 日付の形式が正しくありません。\n例: `2025-11-20` または `11/20`",
        ephemeral: true,
      });
      return;
    }

    // リマインド日時を計算（前日の18時）
    const remindDate = new Date(targetDate);
    remindDate.setDate(remindDate.getDate() - 1);
    remindDate.setHours(17, 10, 0, 0);

    // 過去の日時チェック
    if (remindDate.getTime() < Date.now()) {
      await interaction.reply({
        content: "❌ 過去の日時にはリマインドを設定できません。",
        ephemeral: true,
      });
      return;
    }

    // リマインドデータを保存
    const reminders = loadReminders();
    const newReminder = {
      id: Date.now().toString(),
      channelId: interaction.channelId,
      userId: user.id,
      targetDate: targetDate.toISOString(),
      remindDate: remindDate.toISOString(),
      createdAt: new Date().toISOString(),
      createdBy: interaction.user.id,
    };
    reminders.push(newReminder);
    saveReminders(reminders);

    const formatDate = (date) => {
      return `${date.getFullYear()}年${
        date.getMonth() + 1
      }月${date.getDate()}日`;
    };

    await interaction.reply(
      `リマインドを設定しました！\n📅 実施日: ${formatDate(
        targetDate
      )}\n⏰ リマインド: ${formatDate(remindDate)} 18:00\n👤 担当者: <@${
        user.id
      }>`
    );
  },
};
