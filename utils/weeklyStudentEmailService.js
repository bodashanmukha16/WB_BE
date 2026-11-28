import mongoose from "mongoose";
import getSuperAdminDb from "../super_admin_backend/utils/superAdminDb.js";
import { createEmailTransporter } from "./studentWelcomeEmailService.js";

const WORKBENCH_LOGO_URL =
  "https://res.cloudinary.com/dja3u3qwa/image/upload/v1771704478/logo_new_grbbdt.png";
const DEFAULT_COLLEGE_LOGO =
  "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?w=150&auto=format&fit=crop&q=80";
const DEFAULT_PORTAL_URL = "https://wb-fe.onrender.com/";

const WEEKLY_THEMES = [
  {
    badge: "WEEKLY KICKOFF • WORKBENCH CAMPUS",
    accentGradient: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 45%, #4338ca 100%)",
    headline: "Start Your Week Strong & Stay Ahead!",
    lead: "Every lecture attended, every lab completed, and every practice quiz solved brings you one step closer to your dream career.",
    proTipTitle: "Weekly Focus Tip: Consistency Beats Cramming",
    proTipBody:
      "Spend just 20 minutes on WorkBench reviewing your active courses, checking your subject-wise attendance, and sharpening your problem-solving streak.",
    quote: "“Success is the sum of small efforts, repeated day in and day out.”"
  },
  {
    badge: "CODE & CONQUER • WEEKLY DIGEST",
    accentGradient: "linear-gradient(135deg, #0f172a 0%, #0c4a6e 45%, #0284c7 100%)",
    headline: "Level Up Your Technical Edge This Week!",
    lead: "Great engineers are built through steady curiosity and hands-on practice. Your WorkBench learning hub is ready whenever you are.",
    proTipTitle: "Weekly Focus Tip: Practice With Purpose",
    proTipBody:
      "Explore your branch curriculum modules, test your concepts in online assessments, and keep your academic dossier placement-ready.",
    quote: "“First, solve the problem. Then, write the code.”"
  },
  {
    badge: "CAMPUS PULSE • WEEKLY CHECK-IN",
    accentGradient: "linear-gradient(135deg, #1e1b4b 0%, #312e81 45%, #6d28d9 100%)",
    headline: "Your Weekly Campus Check-In Is Here!",
    lead: "Stay on top of attendance milestones, upcoming online exams, and official notices from your faculty — all in one unified portal.",
    proTipTitle: "Weekly Focus Tip: Keep Attendance Above 75%",
    proTipBody:
      "Log in to WorkBench today to verify your latest attendance records and make sure you never miss an important department announcement.",
    quote: "“Discipline is the bridge between goals and accomplishment.”"
  },
  {
    badge: "FUTURE READY • WORKBENCH GREETINGS",
    accentGradient: "linear-gradient(135deg, #064e3b 0%, #047857 45%, #0284c7 100%)",
    headline: "Build Momentum That Sets You Apart!",
    lead: "New week, new opportunities to learn something impactful. Keep pushing your boundaries across academics, projects, and assessments.",
    proTipTitle: "Weekly Focus Tip: Review & Reflect",
    proTipBody:
      "Check your past exam scores and topic progress on WorkBench to spot quick wins and stay ahead of semester deadlines.",
    quote: "“The future belongs to those who prepare for it today.”"
  }
];

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const isValidEmail = (email) =>
  typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Compute ISO week number (1-53) for deterministic weekly theme rotation.
 */
export const getIsoWeekNumber = (date = new Date()) => {
  const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  return Math.ceil(((utcDate - yearStart) / 86400000 + 1) / 7);
};

export const getWeeklyTheme = (date = new Date()) => {
  const weekNumber = getIsoWeekNumber(date);
  return {
    weekNumber,
    ...WEEKLY_THEMES[(weekNumber - 1) % WEEKLY_THEMES.length]
  };
};

/**
 * Build an attractive, responsive HTML greeting email for a student.
 */
export const generateWeeklyStudentGreetingHTML = ({
  student,
  organization,
  pulse = { activeExamCount: 0, latestNotification: null },
  portalUrl = DEFAULT_PORTAL_URL,
  date = new Date()
}) => {
  const theme = getWeeklyTheme(date);
  const fullName = escapeHtml(student.fullname || student.username || "Student");
  const firstName = escapeHtml((student.fullname || student.username || "Student").trim().split(/\s+/)[0]);
  const rollNumber = escapeHtml(student.username || "N/A");
  const branch = escapeHtml((student.branch || "CSE").toUpperCase());
  const year = escapeHtml(student.year || 1);
  const semester = escapeHtml(student.semester || 1);
  const section = escapeHtml((student.section || "A").toUpperCase());

  const collegeName = escapeHtml(organization.name || "WorkBench Partner Institution");
  const collegeCode = escapeHtml((organization.code || organization.orgId || "WB").toUpperCase());
  const collegeLogo = organization.logo || DEFAULT_COLLEGE_LOGO;

  const weekLabel = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });

  const latestNoticeBlock = pulse.latestNotification
    ? `
      <tr>
        <td style="padding: 12px 14px; background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px;">
          <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; color: #1d4ed8; margin-bottom: 4px;">
            📢 Latest Campus Circular (${escapeHtml(pulse.latestNotification.category || "Notice")})
          </div>
          <div style="font-size: 13px; font-weight: 700; color: #0f172a; line-height: 1.4;">
            ${escapeHtml(pulse.latestNotification.title)}
          </div>
        </td>
      </tr>
      <tr><td style="height: 10px;"></td></tr>
    `
    : "";

  return `
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>[WorkBench] Weekly Student Greetings - ${collegeName}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td {font-family: Arial, Helvetica, sans-serif !important;}
  </style>
  <![endif]-->
  <style type="text/css">
    @media only screen and (max-width: 600px) {
      .inner-container { width: 100% !important; }
      .content-pad { padding: 24px 18px !important; }
      .cta-btn { width: 100% !important; text-align: center !important; box-sizing: border-box !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">

  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #0f172a; padding: 36px 12px;">
    <tr>
      <td align="center">
        <table border="0" cellpadding="0" cellspacing="0" width="640" class="inner-container" style="width: 640px; max-width: 640px; background-color: #ffffff; border-radius: 22px; overflow: hidden; border: 1px solid #334155; box-shadow: 0 24px 48px -12px rgba(0,0,0,0.45);">

          <!-- Hero Banner -->
          <tr>
            <td style="background: ${theme.accentGradient}; padding: 38px 32px; text-align: center; color: #ffffff;">
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="center">
                    <img src="${WORKBENCH_LOGO_URL}" alt="WorkBench" width="128" style="display: block; max-width: 128px; height: auto; margin: 0 auto 14px auto;" />

                    <span style="display: inline-block; background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.32); color: #e0e7ff; font-size: 11px; font-weight: 800; letter-spacing: 1.4px; text-transform: uppercase; padding: 6px 16px; border-radius: 999px; margin-bottom: 16px;">
                      ⚡ ${theme.badge} &bull; WEEK ${theme.weekNumber}
                    </span>

                    <h1 style="margin: 0 0 10px 0; font-size: 26px; font-weight: 900; line-height: 1.22; color: #ffffff;">
                      ${theme.headline}
                    </h1>

                    <p style="margin: 0; font-size: 14px; font-weight: 600; color: #dbeafe;">
                      ${collegeName} (${collegeCode}) &bull; ${weekLabel}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td class="content-pad" style="padding: 34px 32px; background-color: #ffffff;">

              <!-- Institution Identity Strip -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 22px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 12px 16px;">
                <tr>
                  <td width="52" valign="middle">
                    <img src="${escapeHtml(collegeLogo)}" alt="${collegeName}" width="44" height="44" style="display: block; width: 44px; height: 44px; border-radius: 12px; object-fit: cover; border: 1px solid #cbd5e1;" />
                  </td>
                  <td valign="middle" style="padding-left: 12px;">
                    <div style="font-size: 14px; font-weight: 800; color: #0f172a;">${collegeName}</div>
                    <div style="font-size: 12px; font-weight: 600; color: #64748b;">Active WorkBench Campus &bull; Roll No: <span style="color: #4338ca; font-family: monospace;">${rollNumber}</span></div>
                  </td>
                </tr>
              </table>

              <!-- Personalized Greeting -->
              <h2 style="margin: 0 0 10px 0; font-size: 21px; font-weight: 800; color: #0f172a;">
                Happy New Week, ${firstName}! 👋
              </h2>

              <p style="margin: 0 0 22px 0; font-size: 15px; line-height: 1.7; color: #475569;">
                ${theme.lead} Here is your personalized <strong>WorkBench</strong> weekly snapshot to keep you connected, inspired, and ahead in your academics.
              </p>

              <!-- Student Academic Snapshot -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 22px; background-color: #f8fafc; border-radius: 16px; border: 1px solid #e2e8f0; padding: 14px 18px;">
                <tr>
                  <td colspan="2" style="padding-bottom: 10px; font-size: 11px; font-weight: 900; text-transform: uppercase; letter-spacing: 1px; color: #4338ca;">
                    🎓 Your Student Snapshot
                  </td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b; font-weight: 600; border-top: 1px solid #e2e8f0;">Student Name</td>
                  <td align="right" style="padding: 7px 0; font-size: 13px; color: #0f172a; font-weight: 800; border-top: 1px solid #e2e8f0;">${fullName}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b; font-weight: 600; border-top: 1px solid #f1f5f9;">Branch &amp; Section</td>
                  <td align="right" style="padding: 7px 0; font-size: 13px; color: #0284c7; font-weight: 800; border-top: 1px solid #f1f5f9;">${branch} &bull; Section ${section}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b; font-weight: 600; border-top: 1px solid #f1f5f9;">Academic Standing</td>
                  <td align="right" style="padding: 7px 0; font-size: 13px; color: #7c3aed; font-weight: 800; border-top: 1px solid #f1f5f9;">Year ${year} &bull; Semester ${semester}</td>
                </tr>
                <tr>
                  <td style="padding: 7px 0; font-size: 13px; color: #64748b; font-weight: 600; border-top: 1px solid #f1f5f9;">Active Campus Exams</td>
                  <td align="right" style="padding: 7px 0; font-size: 13px; color: #059669; font-weight: 800; border-top: 1px solid #f1f5f9;">${pulse.activeExamCount} Open Now</td>
                </tr>
              </table>

              <!-- Campus Pulse & Pro Tip -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 24px;">
                ${latestNoticeBlock}
                <tr>
                  <td style="padding: 16px 18px; background-color: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 14px;">
                    <div style="font-size: 12px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.8px; color: #4338ca; margin-bottom: 6px;">
                      💡 ${theme.proTipTitle}
                    </div>
                    <div style="font-size: 13.5px; line-height: 1.6; color: #3730a3; font-weight: 500;">
                      ${theme.proTipBody}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- WorkBench Highlights -->
              <div style="font-size: 12px; font-weight: 900; text-transform: uppercase; letter-spacing: 1px; color: #0f172a; margin-bottom: 10px;">
                🚀 Quick Actions on WorkBench This Week
              </div>
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 24px;">
                <tr>
                  <td style="padding: 6px 0; font-size: 13.5px; color: #334155;">
                    📊 <strong>Check Live Attendance</strong> &mdash; Track your subject-wise percentages in real time.
                  </td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; font-size: 13.5px; color: #334155;">
                    📝 <strong>Attempt Practice &amp; Active Exams</strong> &mdash; Stay sharp and view instant results.
                  </td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; font-size: 13.5px; color: #334155;">
                    📚 <strong>Continue Enrolled Courses</strong> &mdash; Build skills alongside your semester syllabus.
                  </td>
                </tr>
              </table>

              <!-- Quote Box -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 26px;">
                <tr>
                  <td style="border-left: 4px solid #4338ca; background-color: #f8fafc; padding: 12px 16px; border-radius: 0 10px 10px 0; font-size: 13.5px; font-style: italic; font-weight: 600; color: #334155;">
                    ${theme.quote}
                  </td>
                </tr>
              </table>

              <!-- Primary CTA -->
              <table border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="center">
                    <a href="${escapeHtml(portalUrl)}" class="cta-btn" style="background: linear-gradient(135deg, #312e81 0%, #4338ca 50%, #2563eb 100%); color: #ffffff; text-decoration: none; padding: 15px 36px; border-radius: 999px; font-weight: 900; font-size: 15px; letter-spacing: 0.4px; display: inline-block; box-shadow: 0 10px 24px -6px rgba(67, 56, 202, 0.5);">
                      OPEN WORKBENCH PORTAL &rarr;
                    </a>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 24px 32px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; line-height: 1.6;">
              <p style="margin: 0; font-weight: 900; color: #1e1b4b; font-size: 13px;">WorkBench Autonomous Campus ERP Platform</p>
              <p style="margin: 4px 0 0 0; color: #475569; font-weight: 600;">Weekly Student Greeting &bull; ${collegeName} (${collegeCode})</p>
              <p style="margin: 8px 0 0 0; font-size: 11px; color: #94a3b8;">You are receiving this weekly digest as a registered student on WorkBench.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>
  `;
};

/**
 * Fetch active institutions whose subscription is active and not expired.
 * Supports comma-separated orgFilter values (e.g. "svck,aits").
 */
export const getActiveInstitutions = async (orgFilter = "") => {
  const { OrganizationRegistry } = getSuperAdminDb();
  const now = new Date();

  const query = {
    status: "active"
  };

  if (orgFilter && orgFilter.trim()) {
    const tokens = orgFilter
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    if (tokens.length > 0) {
      const regexes = tokens.map(
        (token) => new RegExp(`^${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")
      );
      query.$or = [{ orgId: { $in: regexes } }, { code: { $in: regexes } }];
    }
  }

  const orgs = await OrganizationRegistry.find(query).sort({ name: 1 }).lean();

  // Filter validUntil in JS to match tenantMiddleware (handles both Date and ISO String fields)
  return orgs.filter((org) => !org.validUntil || new Date(org.validUntil) >= now);
};

/**
 * Fetch lightweight campus activity stats once per institution.
 */
const getOrganizationPulse = async (tenantDb) => {
  let activeExamCount = 0;
  let latestNotification = null;

  try {
    activeExamCount = await tenantDb.collection("org_exams").countDocuments({ status: "active" });
  } catch (_) {}

  try {
    latestNotification = await tenantDb
      .collection("college_notifications")
      .find({})
      .sort({ createdAt: -1 })
      .limit(1)
      .next();
  } catch (_) {}

  return { activeExamCount, latestNotification };
};

/**
 * Send weekly greeting emails to all students belonging to active institutions.
 */
export const sendWeeklyStudentGreetings = async ({
  dryRun = false,
  orgFilter = "",
  testEmail = "",
  delayMs = 150
} = {}) => {
  const smtpUser = process.env.EMAIL || process.env.SMTP_USER || process.env.EMAIL_USER;
  const smtpPass = process.env.EMAIL_PASS || process.env.SMTP_PASS;

  if (!dryRun && (!smtpUser || !smtpPass)) {
    throw new Error(
      "Missing SMTP credentials (EMAIL / SMTP_USER and EMAIL_PASS / SMTP_PASS). Cannot send emails."
    );
  }

  const portalUrl =
    process.env.STUDENT_PORTAL_URL || process.env.FRONTEND_URL || DEFAULT_PORTAL_URL;
  const senderAddress = smtpUser || "workbench.portal@gmail.com";
  const now = new Date();
  const theme = getWeeklyTheme(now);

  const activeOrgs = await getActiveInstitutions(orgFilter);
  console.log(`🏛️ Found ${activeOrgs.length} active institution(s) for Week ${theme.weekNumber}.`);

  const transporter = !dryRun
    ? createEmailTransporter({
        pool: true,
        maxConnections: 3,
        maxMessages: 100
      })
    : null;

  if (transporter) {
    await transporter.verify();
    console.log("✅ SMTP transporter verified and ready.");
  }

  const summary = {
    weekNumber: theme.weekNumber,
    themeHeadline: theme.headline,
    dryRun,
    organizationsProcessed: 0,
    totalStudentsFound: 0,
    sent: 0,
    failed: 0,
    skippedInvalid: 0,
    skippedDuplicate: 0,
    details: []
  };

  try {
    if (testEmail && testEmail.trim()) {
      if (!isValidEmail(testEmail)) {
        throw new Error(`Invalid TEST_EMAIL address: ${testEmail}`);
      }

      const sampleOrg = activeOrgs[0] || {
        orgId: "workbench",
        name: "WorkBench Demo Institution",
        code: "WB",
        logo: DEFAULT_COLLEGE_LOGO
      };

      let sampleStudent = {
        username: "WB2026001",
        fullname: "WorkBench Student",
        email: testEmail.trim(),
        branch: "CSE",
        year: 3,
        semester: 1,
        section: "A"
      };
      let pulse = { activeExamCount: 2, latestNotification: null };

      if (activeOrgs[0]) {
        const dbName = activeOrgs[0].dbName || `wb_org_${activeOrgs[0].orgId.toLowerCase().trim()}`;
        const tenantDb = mongoose.connection.useDb(dbName, { useCache: true });
        pulse = await getOrganizationPulse(tenantDb);
        const firstStudent = await tenantDb
          .collection("stu_database")
          .findOne({ $or: [{ role: "student" }, { role: { $exists: false } }, { role: null }] });
        if (firstStudent) {
          sampleStudent = firstStudent;
        }
      }

      const html = generateWeeklyStudentGreetingHTML({
        student: sampleStudent,
        organization: sampleOrg,
        pulse,
        portalUrl,
        date: now
      });

      const subject = `[WorkBench] ✨ Weekly Campus Greeting — ${sampleOrg.name}`;
      if (dryRun) {
        console.log(`🧪 [DRY RUN] Would send test greeting to ${testEmail.trim()} (${subject})`);
      } else {
        await transporter.sendMail({
          from: `"${sampleOrg.name} - WorkBench" <${senderAddress}>`,
          to: testEmail.trim(),
          subject,
          html
        });
        console.log(`✅ Sent test weekly greeting to ${testEmail.trim()}`);
      }

      summary.organizationsProcessed = activeOrgs.length;
      summary.totalStudentsFound = 1;
      summary.sent = 1;
      summary.details.push({
        orgId: sampleOrg.orgId,
        name: sampleOrg.name,
        students: 1,
        sent: 1,
        failed: 0,
        skippedInvalid: 0,
        skippedDuplicate: 0
      });
      return summary;
    }

    for (const org of activeOrgs) {
      const seenOrgEmails = new Set();
      const cleanOrgId = (org.orgId || "").toLowerCase().trim();
      const dbName = org.dbName || `wb_org_${cleanOrgId}`;
      const tenantDb = mongoose.connection.useDb(dbName, { useCache: true });

      const students = await tenantDb
        .collection("stu_database")
        .find({
          $or: [{ role: "student" }, { role: { $exists: false } }, { role: null }]
        })
        .toArray();

      const pulse = await getOrganizationPulse(tenantDb);
      const orgStats = {
        orgId: cleanOrgId,
        name: org.name,
        dbName,
        students: students.length,
        sent: 0,
        failed: 0,
        skippedInvalid: 0,
        skippedDuplicate: 0
      };

      console.log(
        `\n🏫 Institution [${org.name}] (${cleanOrgId} -> ${dbName}): ${students.length} student(s)`
      );

      summary.organizationsProcessed += 1;
      summary.totalStudentsFound += students.length;

      for (const student of students) {
        const rawEmail = (student.email || "").trim().toLowerCase();
        if (!isValidEmail(rawEmail)) {
          orgStats.skippedInvalid += 1;
          summary.skippedInvalid += 1;
          continue;
        }

        if (seenOrgEmails.has(rawEmail)) {
          orgStats.skippedDuplicate += 1;
          summary.skippedDuplicate += 1;
          continue;
        }
        seenOrgEmails.add(rawEmail);

        const html = generateWeeklyStudentGreetingHTML({
          student,
          organization: org,
          pulse,
          portalUrl,
          date: now
        });

        const firstName = (student.fullname || student.username || "Student").trim().split(/\s+/)[0];
        const subject = `[WorkBench] ✨ Happy New Week, ${firstName}! — ${org.name}`;

        if (dryRun) {
          orgStats.sent += 1;
          summary.sent += 1;
          continue;
        }

        try {
          await transporter.sendMail({
            from: `"${org.name} - WorkBench" <${senderAddress}>`,
            to: rawEmail,
            subject,
            html
          });
          orgStats.sent += 1;
          summary.sent += 1;
          if (delayMs > 0) {
            await sleep(delayMs);
          }
        } catch (mailErr) {
          orgStats.failed += 1;
          summary.failed += 1;
          console.error(`   ❌ Failed to send to ${rawEmail}: ${mailErr.message}`);
        }
      }

      console.log(
        `   📊 Done [${cleanOrgId}]: sent=${orgStats.sent}, failed=${orgStats.failed}, invalid=${orgStats.skippedInvalid}, duplicate=${orgStats.skippedDuplicate}`
      );
      summary.details.push(orgStats);
    }

    return summary;
  } finally {
    if (transporter) {
      transporter.close();
    }
  }
};

export const formatStepSummaryMarkdown = (summary) => {
  const lines = [
    `## 📧 WorkBench Weekly Student Greetings (Week ${summary.weekNumber})`,
    "",
    `- **Mode:** ${summary.dryRun ? "🧪 Dry Run (No emails sent)" : "🚀 Live Dispatch"}`,
    `- **Theme:** ${summary.themeHeadline}`,
    `- **Active Institutions Processed:** ${summary.organizationsProcessed}`,
    `- **Students Found:** ${summary.totalStudentsFound}`,
    `- **Emails Sent:** ${summary.sent}`,
    `- **Failed:** ${summary.failed}`,
    `- **Skipped (Invalid / Duplicate):** ${summary.skippedInvalid} / ${summary.skippedDuplicate}`,
    ""
  ];

  if (summary.details.length > 0) {
    lines.push("| Institution | Org ID | Students | Sent | Failed | Skipped (Invalid / Dup) |");
    lines.push("| --- | --- | ---: | ---: | ---: | ---: |");
    for (const d of summary.details) {
      lines.push(
        `| ${d.name} | \`${d.orgId}\` | ${d.students} | ${d.sent} | ${d.failed} | ${d.skippedInvalid} / ${d.skippedDuplicate} |`
      );
    }
  }

  return lines.join("\n");
};
