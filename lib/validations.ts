import { z } from "zod";

export const appointmentSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(50),
  phone: z
    .string()
    .min(10, "Enter a valid 10-digit phone number")
    .max(13)
    .regex(/^[6-9]\d{9}$/, "Enter a valid Indian mobile number"),
  department: z.string().min(1, "Please select a department"),
  doctor: z.string().optional(),
  date: z.string().min(1, "Please select a date"),
  message: z.string().optional(),
});

export type AppointmentInput = z.infer<typeof appointmentSchema>;
