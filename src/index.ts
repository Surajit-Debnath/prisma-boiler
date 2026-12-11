import "dotenv/config";
import express from "express";
import cors from "cors";
import { db } from "./prisma/db.js";
const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(express.json());

// Health check
app.get("/", (req, res) => {
  res.json({
    message: "Prisma 8 Backend is running",
  });
});

// Create a user
app.post("/api/users", async (req, res) => {
  try {
    const { name, email, username ,age} = req.body ?? {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof username !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !username.trim()
    ) {
      return res.status(400).json({
        message: "Valid name, email and username are required",
      });
    }

    const user = await db.orm.public.User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      username: username.trim(),
      age:age
    });

    return res.status(201).json({
      message: "User created successfully",
      user,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Failed to create user",
    });
  }
});

// Get all users
app.get("/api/users", async (req, res) => {
  try {
    const users = await db.orm.public.User.all();

    return res.status(200).json(users);
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      message: "Failed to fetch users",
    });
  }
});

async function startServer() {
  try {
    await db.orm.public.User.all();

    console.log("PostgreSQL connected successfully");

    app.listen(PORT, () => {
      console.log(
        `Server running at http://localhost:${PORT}`
      );
    });
  } catch (error) {
    console.error("Database connection failed:", error);
    await db.close();
    process.exit(1);
  }
}

startServer();
