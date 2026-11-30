
const RecurringTransaction = require("../models/RecurringTransaction");
const Expense = require("../models/Expense");
const Income = require("../models/Income");
const { calculateNextDueDate } = require("../utils/recurrenceDateHelper");
const { randomUUID } = require("crypto");

const LOCK_DURATION_MS = 5 * 60 * 1000; // 5 minutes

let isProcessing = false;

const processDueRecurringTransactions = async () => {
  if (isProcessing) return;

  isProcessing = true;

  try {
    const now = new Date();

    const dueSchedules = await RecurringTransaction.find({
      status: "active",
      nextDueDate: { $lte: now },
    })
      .select("_id")
      .sort({ nextDueDate: 1 });

    for (const candidate of dueSchedules) {
      const lockToken = randomUUID();
      const lockExpiry = new Date(Date.now() + LOCK_DURATION_MS);

      let schedule;

      try {
        // Atomically claim this schedule.
        schedule = await RecurringTransaction.findOneAndUpdate(
          {
            _id: candidate._id,
            status: "active",
            nextDueDate: { $lte: new Date() },
            $or: [
              { processingLockUntil: null },
              { processingLockUntil: { $lte: new Date() } },
            ],
          },
          {
            $set: {
              processingLockUntil: lockExpiry,
              processingLockToken: lockToken,
            },
          },
          { new: true }
        );

        // Another process already claimed this schedule.
        if (!schedule) continue;

        const dueDate = new Date(schedule.nextDueDate);

        // Schedule already passed its end date.
        if (schedule.endDate && dueDate > schedule.endDate) {
          await RecurringTransaction.findOneAndUpdate(
            { _id: schedule._id, processingLockToken: lockToken },
            {
              $set: { status: "completed" },
              $unset: {
                processingLockUntil: 1,
                processingLockToken: 1,
              },
            }
          );

          continue;
        }

        // Generate the scheduled transaction.
        try {
          if (schedule.type === "expense") {
            await Expense.create({
              amount: schedule.amount,
              category: schedule.category,
              date: dueDate,
              description: schedule.description || "",
              paymentMethod: "Recurring",
              recurringScheduleId: schedule._id,
              recurrenceOccurrence: dueDate,
            });
          } else if (schedule.type === "income") {
            await Income.create({
              amount: schedule.amount,
              category: schedule.category,
              date: dueDate,
              description: schedule.description || "",
              source: schedule.description || schedule.category,
              recurringScheduleId: schedule._id,
              recurrenceOccurrence: dueDate,
            });
          } else {
            throw new Error("Unsupported recurring transaction type");
          }
        } catch (creationError) {
          // Unique index prevents duplicate occurrences.
          if (creationError.code !== 11000) {
            throw creationError;
          }

          console.log(
            `Duplicate occurrence prevented: ${schedule._id}`
          );
        }

        // Calculate the next occurrence.
        const nextDueDate = calculateNextDueDate(
          dueDate,
          schedule.frequency,
          schedule.startDate
        );

        if (!(nextDueDate instanceof Date) || isNaN(nextDueDate.getTime())) {
          throw new Error("Invalid next recurring due date");
        }

        const nextStatus =
          schedule.endDate && nextDueDate > schedule.endDate
            ? "completed"
            : "active";

        // Advance the schedule and release the lock atomically.
        const updatedSchedule =
          await RecurringTransaction.findOneAndUpdate(
            {
              _id: schedule._id,
              processingLockToken: lockToken,
            },
            {
              $set: {
                lastGeneratedDate: dueDate,
                nextDueDate,
                status: nextStatus,
              },
              $unset: {
                processingLockUntil: 1,
                processingLockToken: 1,
              },
            },
            { new: true }
          );

        if (!updatedSchedule) {
          console.error(
            `Schedule update failed or lock was lost: ${schedule._id}`
          );
          continue;
        }

        console.log(
          `Recurring ${schedule.type} processed: ${schedule._id}`
        );
      } catch (error) {
        console.error(
          `Failed to process schedule ${candidate._id}:`,
          error.message
        );
      } finally {
        // Release the lock if the schedule wasn't advanced.
        await RecurringTransaction.updateOne(
          {
            _id: candidate._id,
            processingLockToken: lockToken,
          },
          {
            $unset: {
              processingLockUntil: 1,
              processingLockToken: 1,
            },
          }
        ).catch((releaseError) => {
          console.error(
            `Lock release failed for ${candidate._id}:`,
            releaseError.message
          );
        });
      }
    }
  } catch (error) {
    console.error("Recurring processor error:", error.message);
  } finally {
    isProcessing = false;
  }
};

module.exports = { processDueRecurringTransactions };
