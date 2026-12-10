/**
 * Build login welcome or time-based greeting message.
 * @param {object} params
 * @param {string} params.name - User's display name.
 * @param {boolean} params.isNewUser - Whether this is the user's first login.
 * @param {number} [params.clientHour] - Optional hour (0-23) from client device.
 * @returns {string}
 */
const buildLoginGreeting = ({ name, isNewUser, clientHour }) => {
  const safeName = (name || 'User').trim();
  if (isNewUser) {
    return `Welcome to Expense Tracker, ${safeName}! Your account is all set.`;
  }

  const hour =
    Number.isInteger(clientHour) && clientHour >= 0 && clientHour <= 23
      ? clientHour
      : new Date().getHours();

  if (hour >= 5 && hour < 12) {
    return `Good Morning, ${safeName}!`;
  }
  if (hour >= 12 && hour < 17) {
    return `Good Afternoon, ${safeName}!`;
  }
  if (hour >= 17 && hour < 21) {
    return `Good Evening, ${safeName}!`;
  }
  return `Good Night, ${safeName}!`;
};

module.exports = { buildLoginGreeting };
