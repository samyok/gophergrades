import { MessageBuilder, Webhook } from "discord-webhook-node";
import { reportEmbed } from "../../lib/reportEmbed.mjs";

const hook = new Webhook(process.env.DISCORD_WEBHOOK);

export default async (req, res) => {
  const report = reportEmbed(req.body);

  if (!report) {
    res.status(400).end();
    return;
  }

  const embed = new MessageBuilder()
    .setTitle(report.title)
    .setDescription(report.description)
    .setColor(0x5b0013)
    .setTimestamp();

  await hook.send(embed);

  res.status(200).json({ message: "Success" });
};
