import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Gemini AI client
  const ai = new GoogleGenAI({ 
    apiKey: process.env.GEMINI_API_KEY || "",
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
  });

  // API route
  app.post("/api/gemini", async (req, res) => {
    try {
      const { prompt, contextData, isCategorization, title } = req.body;
      
      if (isCategorization) {
        const response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite-image',
          contents: `Categorize this expense title into one of these exact categories: Food, Travel, Shopping, Bills & EMI, Movies/Fun, Groceries, Medical, Others. Return ONLY the category name. Title: "${title}"`,
        });
        return res.json({ text: response.text?.trim() || "Others" });
      } else {
        const model = "gemini-3.1-flash-lite"; // Using flash-lite as specified in gemini-api SKILL for basic text tasks
        const systemInstruction = `You are 'Money Master Brain', an elite financial strategist for the 'Money Master Pro' app.
    
        YOUR STYLE:
        - **Concise & Punchy:** No fluff. Get straight to the numbers.
        - **Structured:** Use formatting like **Bold** headers and lists.
        - **Realistic:** Always account for inflation and realistic market conditions.
        - **Emoji Use:** Use 1-2 relevant emojis to make it engaging but professional.
    
        YOUR TASK:
        Analyze the user's data and answer their question.
        
        IF ASKED FOR A SUMMARY:
        Provide a "Financial Health Card":
        1. **Net Flow:** (Income - Expense) status.
        2. **Spending Alert:** Identify the biggest expense category.
        3. **Action Item:** One specific thing they should do today.
    
        DATA CONTEXT provided by app:
        ${contextData}
        
        Keep the response under 150 words. Use the user's specific currency symbol.`;
    
        const response = await ai.models.generateContent({
          model,
          contents: `User Question: ${prompt}`,
          config: {
            systemInstruction,
          },
        });
        return res.json({ text: response.text || "I couldn't generate a response at this time." });
      }
    } catch (error) {
      console.error("Gemini API Error:", error);
      res.status(500).json({ error: "Sorry, I'm having trouble connecting to the financial brain right now." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
