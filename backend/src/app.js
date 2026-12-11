import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import errorHandler from "./middleware/errorHandler.js";
import prescriptionRoutes from "./routes/prescriptionRoutes.js";
import medicineRoutes from "./routes/medicineRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import reminderRoutes from "./routes/reminderRoutes.js";
import familyRoutes from "./routes/familyRoutes.js";
import pharmacyRoutes from "./routes/pharmacyRoutes.js";

const app = express();

/* -------------------- MIDDLEWARES -------------------- */
app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    // Allow production frontend (Vercel)
    if (process.env.FRONTEND_URL && origin === process.env.FRONTEND_URL) {
      return callback(null, true);
    }
    
    // Allow localhost variations
    if (origin.includes('localhost') || origin.includes('127.0.0.1')) {
      return callback(null, true);
    }
    
    // Allow any 192.168.x.x or 172.x.x.x (local network IPs)
    if (origin.match(/^http:\/\/(192\.168\.|172\.\d+\.)/)) {
      return callback(null, true);
    }
    
    // Default: allow for development
    callback(null, true);
  },
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Prevent browsers and proxies from caching private health API responses
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

/* -------------------- HEALTH CHECK -------------------- */
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    message: "Prescripto backend is running 🚀",
  });
});

/* -------------------- ROUTES -------------------- */
app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/prescription", prescriptionRoutes);
app.use("/api/medicine", medicineRoutes);
app.use("/api/reminders", reminderRoutes);
app.use("/api/family", familyRoutes);
app.use("/api/pharmacy", pharmacyRoutes);

/* ❗ Error middleware ALWAYS LAST */
app.use(errorHandler);

export default app;