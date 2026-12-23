import zlib from "node:zlib";
import { createApp } from "../src/app.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testDb.js";
import { registerClinicAgent, createStaffAgent } from "./helpers.js";
import { env } from "../src/config/env.js";
import { Clinic } from "../src/models/Clinic.js";
import { ClinicSubscription } from "../src/models/ClinicSubscription.js";
import { AuditLog } from "../src/models/AuditLog.js";
import { User } from "../src/models/User.js";

const app = createApp();
const originalBilling = structuredClone(env.billing);

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const hasImage = (pdf) => pdf.toString("latin1").includes("/Subtype /Image");

function pdfText(pdf) {
  const raw = pdf.toString("latin1");
  let text = "";
  for (const [, body] of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    let content;
    try {
      content = zlib
        .inflateSync(Buffer.from(body, "latin1"))
        .toString("latin1");
    } catch {
      continue;
    }
    for (const [, tj] of content.matchAll(/\[(.*?)\]\s*TJ/g)) {
      text += [...tj.matchAll(/<([0-9a-fA-F]*)>/g)]
        .map(([, hex]) => Buffer.from(hex, "hex").toString("latin1"))
        .join("");
      text += "\n";
    }
  }
  return text;
}

const binary = (req) =>
  req.buffer(true).parse((res, cb) => {
    const chunks = [];
    res.on("data", (c) => chunks.push(c));
    res.on("end", () => cb(null, Buffer.concat(chunks)));
  });

beforeAll(async () => {
  await connectTestDB();
});

afterEach(async () => {
  Object.assign(env.billing, structuredClone(originalBilling));
  await clearTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

describe("owner practicing mode (isDoctor)", () => {
  it("defaults owner isDoctor to false and excludes them from ?practicing=true, doctor profile, and bookings", async () => {
    const { agent: ownerAgent, user: owner } = await registerClinicAgent(app);
    expect(owner.isDoctor).toBe(false);

    const meRes = await ownerAgent.get("/api/v1/auth/me");
    expect(meRes.body.data.user.isDoctor).toBe(false);

    const practicingRes = await ownerAgent.get("/api/v1/users?practicing=true");
    expect(practicingRes.status).toBe(200);
    expect(practicingRes.body.data.staff).toEqual([]);

    const getProfile = await ownerAgent.get("/api/v1/users/me/doctor-profile");
    expect(getProfile.status).toBe(400);
    expect(getProfile.body.code).toBe("NOT_A_DOCTOR");

    const patchProfile = await ownerAgent
      .patch("/api/v1/users/me/doctor-profile")
      .send({ qualifications: "MBBS" });
    expect(patchProfile.status).toBe(400);
    expect(patchProfile.body.code).toBe("NOT_A_DOCTOR");

    const patient = (
      await ownerAgent.post("/api/v1/patients").send({
        fullName: "Rahul Sharma",
        age: 34,
        gender: "male",
        phone: "9876543210",
      })
    ).body.data.patient;

    const apptRes = await ownerAgent.post("/api/v1/appointments").send({
      patientId: patient._id,
      doctorId: owner._id,
      scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    expect(apptRes.status).toBe(400);
    expect(apptRes.body.code).toBe("DOCTOR_NOT_FOUND");
  });

  it("forces isDoctor to false for non-owner roles and forbids non-owners from toggling practicing mode", async () => {
    const { agent: ownerAgent } = await registerClinicAgent(app);
    const { agent: adminAgent, email: adminEmail } = await createStaffAgent(
      app,
      ownerAgent,
      "admin",
    );

    const res = await adminAgent
      .patch("/api/v1/users/me/practicing-mode")
      .send({ isDoctor: true });
    expect(res.status).toBe(403);

    const nonOwner = await User.create({
      clinicId: (await User.findOne({ email: adminEmail })).clinicId,
      name: "Nurse Force",
      email: "nurseforce@test.local",
      passwordHash: await User.hashPassword("supersecret123"),
      role: "nurse",
      isDoctor: true,
    });
    expect(nonOwner.isDoctor).toBe(false);
  });

  it("enables isDoctor, supports ?practicing=true, profile/signature, clinical flows, Rx PDF, audit log, and disables cleanly while keeping history", async () => {
    Object.assign(env.billing, structuredClone(originalBilling), {
      enabled: true,
    });
    const { agent: ownerAgent, user: owner } = await registerClinicAgent(app);

    // Enable practicing mode
    const toggleOn = await ownerAgent
      .patch("/api/v1/users/me/practicing-mode")
      .send({ isDoctor: true });
    expect(toggleOn.status).toBe(200);
    expect(toggleOn.body.data.user.isDoctor).toBe(true);

    const audit = await AuditLog.findOne({
      action: "OWNER_DOCTOR_MODE_UPDATED",
    }).lean();
    expect(audit).toBeTruthy();
    expect(audit.metadata).toEqual({ isDoctor: true });

    // Included in ?practicing=true, excluded from strict ?role=doctor
    const practicingList = (
      await ownerAgent.get("/api/v1/users?practicing=true")
    ).body.data.staff;
    expect(practicingList.map((u) => u._id)).toContain(owner._id);

    const strictDoctors = (await ownerAgent.get("/api/v1/users?role=doctor"))
      .body.data.staff;
    expect(strictDoctors).toEqual([]);

    // Usage count incremented
    const billingOn = (await ownerAgent.get("/api/v1/billing")).body.data
      .billing;
    expect(billingOn.usage.doctors).toBe(1);

    // Save doctor profile + signature via /me endpoints
    const profileRes = await ownerAgent
      .patch("/api/v1/users/me/doctor-profile")
      .send({
        qualifications: "MBBS, MD",
        specialization: "General Physician",
        registrationNumber: "MMC-998877",
        registrationCouncil: "Maharashtra Medical Council",
        consultationFee: 600,
      });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.user.doctorProfile.registrationNumber).toBe(
      "MMC-998877",
    );

    const sigRes = await ownerAgent
      .put("/api/v1/users/me/signature")
      .attach("signature", PNG_1X1, {
        filename: "sign.png",
        contentType: "image/png",
      });
    expect(sigRes.status).toBe(200);

    // Create patient, appointment, consultation, finalized prescription, and invoice
    const patient = (
      await ownerAgent.post("/api/v1/patients").send({
        fullName: "Anita Desai",
        age: 29,
        gender: "female",
        phone: "9876543211",
      })
    ).body.data.patient;

    const appt = await ownerAgent.post("/api/v1/appointments").send({
      patientId: patient._id,
      doctorId: owner._id,
      scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    expect(appt.status).toBe(201);

    const consultation = (
      await ownerAgent.post("/api/v1/consultations").send({
        patientId: patient._id,
        doctorId: owner._id,
        appointmentId: appt.body.data.appointment._id,
        diagnosis: "Viral fever",
      })
    ).body.data.consultation;

    const rx = (
      await ownerAgent.post("/api/v1/prescriptions").send({
        patientId: patient._id,
        doctorId: owner._id,
        consultationId: consultation._id,
        medicines: [
          {
            name: "Paracetamol",
            dosage: "500mg",
            frequency: "1-0-1",
            duration: "3 days",
          },
        ],
      })
    ).body.data.prescription;

    await ownerAgent.post(`/api/v1/prescriptions/${rx._id}/finalize`);

    const invoiceRes = await ownerAgent.post("/api/v1/invoices").send({
      patientId: patient._id,
      doctorId: owner._id,
      items: [{ description: "Consultation Fee", quantity: 1, unitPrice: 600 }],
    });
    expect(invoiceRes.status).toBe(201);

    // Owner keeps clinic-wide dashboard & consultation access (not doctor-scoped)
    const { agent: docAgent, email: docEmail } = await createStaffAgent(
      app,
      ownerAgent,
      "doctor",
    );
    const doc = (
      await ownerAgent.get("/api/v1/users?role=doctor")
    ).body.data.staff.find((u) => u.email === docEmail);
    await docAgent.post("/api/v1/consultations").send({
      patientId: patient._id,
      doctorId: doc._id,
      diagnosis: "Migraine",
    });
    const allConsultations = (await ownerAgent.get("/api/v1/consultations"))
      .body.data.consultations;
    expect(allConsultations).toHaveLength(2);

    const dash = (await ownerAgent.get("/api/v1/dashboard")).body.data;
    expect(dash.role).toBe("admin");

    // Disable practicing mode
    const toggleOff = await ownerAgent
      .patch("/api/v1/users/me/practicing-mode")
      .send({ isDoctor: false });
    expect(toggleOff.status).toBe(200);
    expect(toggleOff.body.data.user.isDoctor).toBe(false);
    // doctorProfile preserved!
    expect(toggleOff.body.data.user.doctorProfile.registrationNumber).toBe(
      "MMC-998877",
    );

    const billingOff = (await ownerAgent.get("/api/v1/billing")).body.data
      .billing;
    expect(billingOff.usage.doctors).toBe(1); // only the separate active doctor remains

    const practicingAfter = (
      await ownerAgent.get("/api/v1/users?practicing=true")
    ).body.data.staff;
    expect(practicingAfter.map((u) => u._id)).not.toContain(owner._id);

    // New booking for owner is rejected once turned off
    const rejectedBooking = await ownerAgent.post("/api/v1/appointments").send({
      patientId: patient._id,
      doctorId: owner._id,
      scheduledAt: new Date(Date.now() + 7200_000).toISOString(),
    });
    expect(rejectedBooking.status).toBe(400);
    expect(rejectedBooking.body.code).toBe("DOCTOR_NOT_FOUND");

    // Existing prescription PDF still renders owner's credentials and signature
    const pdfRes = await binary(
      ownerAgent.get(`/api/v1/prescriptions/${rx._id}/pdf`),
    );
    expect(pdfRes.status).toBe(200);
    const text = pdfText(pdfRes.body);
    expect(text).toContain("MBBS, MD");
    expect(text).toContain("Reg. No. MMC-998877 (Maharashtra Medical Council)");
    expect(hasImage(pdfRes.body)).toBe(true);
  });

  it("blocks enabling isDoctor when maxDoctors plan limit is already reached", async () => {
    Object.assign(env.billing, structuredClone(originalBilling), {
      enabled: true,
    });
    const { agent: ownerAgent, clinic } = await registerClinicAgent(app);

    // Move clinic onto Starter plan (maxDoctors: 1)
    await ClinicSubscription.create({
      clinicId: clinic._id,
      plan: "starter",
      status: "active",
      razorpaySubscriptionId: "sub_starter_test",
      currentEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
    });

    // Add 1 active doctor -> Starter limit (1) is now full
    await createStaffAgent(app, ownerAgent, "doctor");

    const res = await ownerAgent
      .patch("/api/v1/users/me/practicing-mode")
      .send({ isDoctor: true });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("PLAN_LIMIT");
    expect(res.body.message).toMatch(/Starter plan allows 1 active doctor/i);
  });

  it("allows disabling practicing mode in read-only billing state so the owner can fit a smaller plan, while blocking re-enabling", async () => {
    Object.assign(env.billing, structuredClone(originalBilling), {
      enabled: true,
    });
    const { agent: ownerAgent, clinic } = await registerClinicAgent(app, {
      isDoctor: true,
    });

    // Expire trial past the grace period -> read-only mode
    await Clinic.updateOne(
      { _id: clinic._id },
      {
        "billing.trialEndsAt": new Date(
          Date.now() - (env.billing.graceDays + 2) * 24 * 3600 * 1000,
        ),
      },
    );

    const disableRes = await ownerAgent
      .patch("/api/v1/users/me/practicing-mode")
      .send({ isDoctor: false });
    expect(disableRes.status).toBe(200);
    expect(disableRes.body.data.user.isDoctor).toBe(false);

    const enableRes = await ownerAgent
      .patch("/api/v1/users/me/practicing-mode")
      .send({ isDoctor: true });
    expect(enableRes.status).toBe(402);
    expect(enableRes.body.code).toBe("SUBSCRIPTION_INACTIVE");
  });

  it("persists isDoctor: true on direct registration when email verification is off", async () => {
    const { agent: ownerAgent, user } = await registerClinicAgent(app, {
      isDoctor: true,
    });
    expect(user.role).toBe("owner");
    expect(user.isDoctor).toBe(true);

    const practicing = (await ownerAgent.get("/api/v1/users?practicing=true"))
      .body.data.staff;
    expect(practicing.map((u) => u._id)).toContain(user._id);
  });
});
