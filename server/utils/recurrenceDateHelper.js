
const getDaysInMonth = (year, month) => {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
};

// Calculate the next occurrence while preserving the original date anchor
const calculateNextDueDate = (currentDueDate, frequency, startDate) => {
  const current = new Date(currentDueDate);
  const anchor = new Date(startDate);

  if (isNaN(current.getTime()) || isNaN(anchor.getTime())) {
    throw new Error("Invalid recurrence date");
  }

  let nextDate;

  switch (frequency) {
    case "daily":
      nextDate = new Date(current);
      nextDate.setUTCDate(nextDate.getUTCDate() + 1);
      break;

    case "weekly":
      nextDate = new Date(current);
      nextDate.setUTCDate(nextDate.getUTCDate() + 7);
      break;

    case "monthly": {
      const targetYear = current.getUTCFullYear();
      const targetMonth = current.getUTCMonth() + 1;

      const year = targetYear + Math.floor(targetMonth / 12);
      const month = targetMonth % 12;

      const anchorDay = anchor.getUTCDate();
      const safeDay = Math.min(anchorDay, getDaysInMonth(year, month));

      nextDate = new Date(
        Date.UTC(
          year,
          month,
          safeDay,
          anchor.getUTCHours(),
          anchor.getUTCMinutes(),
          anchor.getUTCSeconds(),
          anchor.getUTCMilliseconds()
        )
      );
      break;
    }

    case "yearly": {
      const year = current.getUTCFullYear() + 1;
      const month = anchor.getUTCMonth();
      const anchorDay = anchor.getUTCDate();
      const safeDay = Math.min(anchorDay, getDaysInMonth(year, month));

      nextDate = new Date(
        Date.UTC(
          year,
          month,
          safeDay,
          anchor.getUTCHours(),
          anchor.getUTCMinutes(),
          anchor.getUTCSeconds(),
          anchor.getUTCMilliseconds()
        )
      );
      break;
    }

    default:
      throw new Error("Unsupported recurrence frequency");
  }

  return nextDate;
};

module.exports = { calculateNextDueDate };
