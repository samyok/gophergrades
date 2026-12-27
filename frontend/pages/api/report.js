import { MessageBuilder, Webhook } from "discord-webhook-node";
import { reportEmbed } from "../../lib/reportEmbed.mjs";

export default async (req, res) => {
  const report = reportEmbed(req.body);

  if (!report) {
    res.status(400).end();
    return;
  }

  if (!process.env.DISCORD_WEBHOOK) {
    // 503 - this deployment has nowhere to send reports
    res.status(503).json({ message: "Reports are not set up" });
    return;
  }

  const embed = new MessageBuilder()
    .setTitle(report.title)
    .setDescription(report.description)
    .setColor(0x5b0013)
    .setTimestamp();

  await new Webhook(process.env.DISCORD_WEBHOOK).send(embed);

  res.status(200).json({ message: "Success" });
};
