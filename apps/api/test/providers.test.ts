import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { config } from "../src/config.ts";
import { analyseImage } from "../src/services/vision.ts";

test(
  "OpenAI adapter against the local HTTP simulation",
  { skip: !process.env.SIMULATION_URL },
  async (t) => {
    config.openaiKey = "simulation-key";
    config.openaiModel = "gpt-4.1-mini";
    config.openaiModels = ["gpt-4.1-mini"];
    const image = await sharp({
      create: { width: 32, height: 32, channels: 3, background: "#33734d" },
    })
      .png()
      .toBuffer();
    await t.test("sends image data and strict schema, with response storage disabled", async () => {
      config.openaiBase = `${process.env.SIMULATION_URL}/openai/v1`;
      const result = await analyseImage(image, "image/png");
      assert.equal(result.category, "waste");
      assert.equal(result.relevant, true);
    });
    for (const scenario of [
      "unavailable",
      "rate-limit",
      "invalid-output",
      "refusal",
      "incomplete",
    ]) {
      await t.test(`handles ${scenario} without accepting unverified output`, async () => {
        config.openaiBase = `${process.env.SIMULATION_URL}/openai/${scenario}`;
        await assert.rejects(
          () => analyseImage(image, "image/png"),
          (e) => e instanceof Error && "statusCode" in e && e.statusCode === 502,
        );
      });
    }
  },
);
