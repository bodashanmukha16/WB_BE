import fs from "fs";
import dotenv from "dotenv";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import {
  sendWeeklyStudentGreetings,
  formatStepSummaryMarkdown
} from "../utils/weeklyStudentEmailService.js";

dotenv.config();

// GitHub Actions exports unset secrets as empty strings (""), which blocks dotenv
// from filling them in. Clear empty strings so .env can act as fallback while
// keeping any non-empty GitHub Secrets intact.
for (const key of [
  "MONGO_URI",
  "EMAIL",
  "EMAIL_PASS",
  "SMTP_HOST",
  "SMTP_PORT",
  "STUDENT_PORTAL_URL"
]) {
  if (process.env[key] !== undefined && process.env[key].trim() === "") {
    delete process.env[key];
  }
}
dotenv.config();

const parseCliArgs = (argv) => {
  const args = {
    dryRun: process.env.DRY_RUN === "true",
    orgFilter: process.env.ORG_FILTER || "",
    testEmail: process.env.TEST_EMAIL || "",
    delayMs: Number(process.env.EMAIL_DELAY_MS || 150)
  };

  for (const token of argv) {
    if (token === "--dry-run") {
      args.dryRun = true;
    } else if (token.startsWith("--org=")) {
      args.orgFilter = token.slice("--org=".length);
    } else if (token.startsWith("--test-email=")) {
      args.testEmail = token.slice("--test-email=".length);
    } else if (token.startsWith("--delay-ms=")) {
      args.delayMs = Number(token.slice("--delay-ms=".length)) || 150;
    }
  }

  return args;
};

const run = async () => {
  const options = parseCliArgs(process.argv.slice(2));

  if (!process.env.MONGO_URI) {
    console.error("❌ MONGO_URI is not set. Please configure it in .env or GitHub Secrets.");
    process.exit(1);
  }

  console.log("====================================================");
  console.log("📧 WorkBench Weekly Student Greeting Mailer");
  console.log(`   Mode: ${options.dryRun ? "DRY RUN" : "LIVE"}`);
  if (options.orgFilter) console.log(`   Org Filter: ${options.orgFilter}`);
  if (options.testEmail) console.log(`   Test Email: ${options.testEmail}`);
  console.log("====================================================");

  try {
    await connectDB();

    const summary = await sendWeeklyStudentGreetings(options);
    const markdownSummary = formatStepSummaryMarkdown(summary);

    console.log("\n" + markdownSummary);

    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdownSummary + "\n");
    }

    if (summary.sent === 0 && summary.failed > 0) {
      console.error("❌ All email deliveries failed.");
      process.exitCode = 1;
    }
  } catch (error) {
    console.error("❌ Weekly mailer job failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
};

run();
