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
    .addStringOption((option) =>
      option
        .setName("担当者")
        .setDescription(
          "担当者を@メンションで指定（複数可、例: @user1 @user2 @user3）"
        )
        .setRequired(true)
    ),
  async execute(interaction) {
    const dateString = interaction.options.getString("実施日");
    const mentionsString = interaction.options.getString("担当者");

    // メンションからユーザーIDを抽出
    const userIdMatches = mentionsString.matchAll(/<@!?(\d+)>/g);
    const userIds = [...userIdMatches].map((match) => match[1]);

    if (userIds.length === 0) {
      await interaction.reply({
        content:
          "❌ 担当者を@メンションで指定してください。\n例: `@user1 @user2`",
        ephemeral: true,
      });
      return;
    }

    // ユーザーオブジェクトとメンバー情報を取得
    const users = [];
    const members = [];
    for (const userId of userIds) {
      try {
        const user = await interaction.client.users.fetch(userId);
        users.push(user);

        // サーバーメンバー情報を取得（ニックネーム用）
        try {
          const member = await interaction.guild.members.fetch(userId);
          members.push(member);
        } catch (error) {
          console.error(`メンバー取得エラー (${userId}):`, error);
          members.push(null);
        }
      } catch (error) {
        console.error(`ユーザー取得エラー (${userId}):`, error);
      }
    }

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
    remindDate.setHours(18, 0, 0, 0);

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

    // 各担当者に対してリマインドを作成
    for (const user of users) {
      const newReminder = {
        id: `${Date.now()}-${user.id}`,
        channelId: interaction.channelId,
        userId: user.id,
        targetDate: targetDate.toISOString(),
        remindDate: remindDate.toISOString(),
        createdAt: new Date().toISOString(),
        createdBy: interaction.user.id,
      };
      reminders.push(newReminder);
    }
    saveReminders(reminders);

    const formatDate = (date) => {
      return `${date.getFullYear()}年${
        date.getMonth() + 1
      }月${date.getDate()}日`;
    };

    // サーバーニックネームまたは@付きユーザー名を表示
    const userNames = users
      .map((user, index) => {
        const member = members[index];
        // サーバーニックネームがあればそれを使用
        if (member && member.nickname) {
          return member.nickname;
        }
        // なければ@付きユーザー名
        return `${user.displayName}`;
      })
      .join(", ");

    await interaction.reply(
      `リマインドを設定しました！\n📅 実施日: ${formatDate(
        targetDate
      )}\n⏰ リマインド: ${formatDate(
        remindDate
      )} 18:00\n👤 担当者: ${userNames}`
    );
  },
};
