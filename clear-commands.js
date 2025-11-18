import { REST, Routes } from "discord.js";
import dotenv from "dotenv";

dotenv.config();

const rest = new REST().setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log("既存のコマンドを削除しています...");

    // グローバルコマンドを削除
    await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), {
      body: [],
    });
    console.log("✅ グローバルコマンドを削除しました");

    // ギルドコマンドも削除（GUILD_IDが設定されている場合）
    if (process.env.GUILD_ID) {
      await rest.put(
        Routes.applicationGuildCommands(
          process.env.CLIENT_ID,
          process.env.GUILD_ID
        ),
        { body: [] }
      );
      console.log("✅ ギルドコマンドを削除しました");
    }

    console.log("すべてのコマンドを削除しました。");
  } catch (error) {
    console.error("エラーが発生しました:", error);
  }
})();
