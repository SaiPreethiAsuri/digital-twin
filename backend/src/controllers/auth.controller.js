const bcrypt = require("bcryptjs");
const User = require("../../models/User");


//Necessary only for plumbing the model but not part of computation logic
const generateUserId = () => {
  return "user_" + Date.now();
};

const register = async (req, res) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        error: "Email and password are required",
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({
        error: "User already exists",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await User.create({
      userId: generateUserId(),
      email,
      name,
      passwordHash,
      role: "LEARNER",
    });

    return res.status(201).json({
      userId: user.userId,
      name: user.name,
      message: "Registration successful",
    });
  } catch (error) {
    console.error("Register failed:", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        error: "Email and password are required",
      });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({
        error: "Invalid credentials",
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        error: "Invalid credentials",
      });
    }

    return res.status(200).json({
      userId: user.userId,
      name: user.name,
      message: "Login successful",
    });
  } catch (error) {
    console.error("Login failed:", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

module.exports = {
  register,
  login,
};
