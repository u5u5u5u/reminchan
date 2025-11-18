import { SlashCommandBuilder } from "discord.js";

export default {
  data: new SlashCommandBuilder()
    .setName("remind")
    .setDescription("リマインド"),
  async execute(interaction) {
    await interaction.reply(
      "私はリマインちゃん！\nリマインドしてやるから、無視すんなよ！"
    );
  },
};
