import mongoose from "mongoose";
import dotenv from "dotenv";
 
dotenv.config();
 
const connectToDb = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MongoDB URI is missing in .env file");
    }
 
    await mongoose.connect(process.env.MONGODB_URI);
 
    console.log("MongoDB connected ✅");
 
  } catch (error) {
    console.error("Database connection failed:", error);
  }
};
 
// Events
mongoose.connection.on("error", (err) => console.log("MongoDB error:", err));
mongoose.connection.on("disconnected", () => {
  console.log("MongoDB disconnected. Retrying in 5 seconds...");
  setTimeout(connectToDb, 5000);
});
 
export default connectToDb;