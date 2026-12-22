export const canPracticeAsDoctor = (user) =>
  Boolean(
    user &&
    (user.role === "doctor" || (user.role === "owner" && user.isDoctor)),
  );

export const PRACTICING_DOCTOR_FILTER = {
  $or: [{ role: "doctor" }, { role: "owner", isDoctor: true }],
};
