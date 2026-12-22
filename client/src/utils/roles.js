export const isPracticingDoctor = (user) =>
  Boolean(
    user &&
    (user.role === 'doctor' || (user.role === 'owner' && user.isDoctor)),
  )
