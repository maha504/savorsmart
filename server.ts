import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

// Load environment variables
dotenv.config();

const app = express();
app.use(express.json());

const PORT = 3000;

// Lazy initialize Gemini API client to prevent crash if key is missing
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn("WARNING: GEMINI_API_KEY environment variable is not set. SavorSmart will run in offline simulation mode.");
    }
    aiClient = new GoogleGenAI({
      apiKey: apiKey || "MOCK_KEY",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// In-memory food images mapped to relevant search keywords
const FOOD_IMAGES: Record<string, string> = {
  acai: "https://lh3.googleusercontent.com/aida-public/AB6AXuBAEKyuwcRnrFohC3mUDOWD8DJ_9Ra-sRAUQ7RrzGd_qG7wGcDOTVeNUyRMw_TTSaH8KDGXMtm44fifvWRtydp0aXdMwNrWxfCeYpahL6FYw8k1hOWRpRfiDMQDSbUG54z-A6iisAKbDQKgevQvMWTlXPpf3-Op9o-x5tzufyMg2jv9YIQzxV6zpZJvnCj0ItJIKnVseGgBAxoCI9ea6HQPTZorLxs5CfLARkhPvctlLBGebsX5e22P",
  quinoa: "https://lh3.googleusercontent.com/aida-public/AB6AXuCLiqgyRuHg0tbeNn8H_tOaZhV1IH0osEVAe7PFYs9slq8jjGBegz7FhifGxkdlEPqTMfGq_cOJHQD32pULM_s6Ss66WDVOTNOYI6MgR4N1OyUrWhREEaZ_tvk6R-GpD7e-WJpK75YB7qkrRI_xnOUpytu-NskjWS602qXfGO6SSKvjZKaMgJmljXLMUjKhb-aDYYL3MipyG7bu9kDyfGKVAuF_EGi8r4wigl-pgA6VnPwfmJ6nANiG",
  salmon: "https://lh3.googleusercontent.com/aida-public/AB6AXuCSZ8yTIoIYBosLc-aRUquJW_U0PwWu3fBzTfujRit5PFFGQircueboBu6sm8pz7gsdUMKzixejzJ-xJWiTr1MYHmXpbJdsDFAxtjqfckYdK1KVUymFSyUKN6X84TH2HV6Y72Ng1Jv_ooP8kqv3fmpty2h7as8vG_nEdQrbNf17w1QesMoMtc2W5Fr870VsBv43XBEjHFTfNigwmA5NI31bAnaeO8m_magDwZb75jHMUXcsbJeuAglE",
  beet: "https://lh3.googleusercontent.com/aida-public/AB6AXuDOqsllFCJ6NGPAxSQr-U5y78U7Ptho7u0JCcLKWAD5FbnGZWjACXzylo5aeVXatJQWKOMl5_glyHxAXj-2J-px9hBh_O38Ofc6CelqXtCryg7eCwfsxQHStsbeMlokdZQpUPB5WG42cn96ntssikWQID9xRvEPe3-v6j_S6YrTZEOjL9zLZdj21ce9_0bTwg44nJoq1sH4S4nTT44CEx7YL_olucn78WsjlqisHATf4q2FAnpgORY6",
  curry: "https://lh3.googleusercontent.com/aida-public/AB6AXuCMTUiIVVAl01zIjvwcc0Op2JkSL3D4s20gzhXtyqy2DXzfOvWcqv8AK1wTEibtrTB_qjyKS7_QnW0S3SjrYgCII8-rp3d-es5HIa2u9gXJ3TEkQQEjkzh2lvaFSB-cM3YoUqF1ozFq1xxWLEwEEQbmf1n04fDTlWAGEtsEnd9o9m6YJpl108Iewx5J1EytvNinozDi6gA6yC8G6A1W0IihiIr8dGcBsBiCdzpTrU9phM8tICNnqZYB",
  toast: "https://lh3.googleusercontent.com/aida-public/AB6AXuBgGDqSmcvMhPlvtrgnRO3wTX_JHTvGJtk5GYdF49rzaSVsbPiPT6gui6rq0VlWrW1HZ_BNDNRhdE9uyFxqx5PjlBR7Yk-mBbPq3nU6b7C09XsAZsyeoV9cMdNFnhdIZD43jv7aFHAQ2g2SAmJ5k9gx-7-Q6nZ0EfNI-YIwdlELDcFSy0w31D4vhSukf9niZ720Wt3RkFWGOFlqOVvGcb8N2iVq1wCzwU7hNqodQThrKH-p-PCdd0W0",
  chickpea: "https://lh3.googleusercontent.com/aida-public/AB6AXuAQfCjt39VB1BQ9rpcXGk9lC4_PxkCuDmkBJGm2UzVTqYXKZNyKgt1rQReP-bUiYfxVgqc7jYE88UV64LcdRYYSEF_-xylSU2oCw_Hf-pSBHgOC2eo5fQlCAqMp7pedzYQoA6DbnuKiCzxwHo-kAfB8QeK9FEbVSiU9I24HB2KS4uVMCQXBchaBsrRDZqKXsSQARp92euiY-aCiT0VXCUnSpGq4H0R0XrJNg4HDjwA1Vz3hWAcCX2WF",
  pasta: "https://lh3.googleusercontent.com/aida-public/AB6AXuBjcSjinvaZBOigRCg2I3GSZljvGr5JSefnZoK2SbCGUpca7vm4iiEUaLBv58YSu3gWOTunka905kEpjRy42v_yQ-2kYuOdUpHD-IteYKGvyO0WUllzuTw4RYIP_WJmxDwRPk2aOJ-4f-4d-bLcYB3nBlBS_3UoM4h6hClVigHppUY6bTpytIq6nz0g1aYB563DRLecZQF5JnWmTJtHomxaQ4KCybo8z0vaKD0i0Cw3E7eWYmrB6HMx",
  smoothie: "https://lh3.googleusercontent.com/aida-public/AB6AXuBIc9wbkNKHPB2SHrMd1CLivPNzDVhoz1b4htM1w0RhcXg-ebprDlZhhe3g4awlCb7RDEGXMQk_dEwwAlJv-jtBQh5Ac3HG8jdmG8dNltdZIFpWeBdPh9uM823xyjukJISO5OC47N5_iD1L0b6Nqq4gWTE-hhBWy_Uy7-lQ2VLokWnqlAJYqt0fL7tMy6JLNCDfyEJjPVte0_qwOSFL6rBShDb9DUU1mvexpWgMwPHSh5y_jyqmAMuh",
  tahini: "https://lh3.googleusercontent.com/aida-public/AB6AXuBsNj-eWNLdM514hwRvOD9ihkjEa3vrBTJmMmQHmPCP5A1Ly1zyCXE02fvZ9wBplt2XvSxXfN21E0MNms3AL54LQggEThL8S3nuwLZa4VUbRT-e9ZLQPKvsn2yiPsvXgRvUJFqpR0pcfiWF2pfs_o6wOonbG3RVNWqzwR-TtnpUEO5IxGVmmQRzE6AVYjzDTbLBxk3K6XAzrvaBfla3Bx-A1pAxCeL9svMv2jZMuR2aqNc-qgwOgR41",
  honey_salmon: "https://lh3.googleusercontent.com/aida-public/AB6AXuCWXPZ-6bVhU1SFKV6gUbE4i5N5-ZCum5hZwzPrKp_ysdUI_1oZxbmf04gXuWkhi6CQu-PA1dPLKEFvTjv4Jp2WjrYqhNuMKEFJVZSmgO5uqAQbdrP5mEkrAXze088n9qI2pL7gDpl-ZQtGj10l0Z8voHDoZwI9t5c3TjTt1bmQur2hGtluDj7ruudadI5PDrza9msYK5ZIQDcQT8CoRHjiPr367JQbbUg-ryenL4IK9ZolIuW6ZEUU",
  tomato: "https://lh3.googleusercontent.com/aida-public/AB6AXuDjC8IPmX38jXh0rK8uYQv2x7k0YAugBQp1tIh17oQXau6Dts53hbACmAnQuLLyNiIOMRfeNuNPby0-Dr_Q-n3YrkTHJ773wPdbS1N-jonvWFedHNiikIvYxG6W6DR8wl3UXqn8ZmK4YIi_Q5xnEl-CQnUvPGiZzfQvbVCgnovxphRtL8unAxloeacjjvxLNl-sJB47C-jOXCzntpNRTJllpfslh9-9f3waroTv09lDF3R86hAuNj7D",
  taco: "https://lh3.googleusercontent.com/aida-public/AB6AXuCOqR1CcodxWPct45k9pdbxSHBpdpvMy7C8TxEckRZSNsoo0cJ-itvF2wdxNl-h8E9UaqwKZ66zr0YfmmTbYcdduHTuJpfyKVxl5NjYvoiylkTsCpm5_b64E-rkKzsLN4yRi1x5xTpA04QhJRMlgOQs3tmCQei4XmbReHwYsslLWVp81xLJaSvVfQ2r4wFeWTRaRG4DFxh_3VQy6MsRzaRIpuTVOnuX1uxPr2SG5nr27So3OeqOrrwd"
};

const DEFAULT_IMAGE = "https://images.unsplash.com/photo-1498837167922-ddd27525d352?q=80&w=600&auto=format&fit=crop";

function getFoodImage(name: string): string {
  const lowercaseName = name.toLowerCase();
  for (const [key, value] of Object.entries(FOOD_IMAGES)) {
    if (lowercaseName.includes(key)) {
      return value;
    }
  }
  return DEFAULT_IMAGE;
}

// 1. GET /api/tips - Smart Tip based on user leftovers & goals
app.post("/api/tips", async (req, res) => {
  try {
    const profile = req.body.profile || {};
    const leftovers = profile.pantryIngredients || ["spinach"];
    const leftoverList = leftovers.join(", ");

    const client = getGeminiClient();
    if (!process.env.GEMINI_API_KEY) {
      // Mock tip
      const mockTip = {
        title: `Use your leftover ${leftovers[0] || "spinach"} today!`,
        tip: `It's reaching its peak freshness. Perfect for tonight's side dish or a morning smoothie to hit your healthy nutrition goals.`,
        suggestedRecipes: [`Green Smoothie Bowl`, `${leftovers[0] || "Spinach"} Salad`]
      };
      return res.json(mockTip);
    }

    const prompt = `Generate a smart, context-aware kitchen tip for a user with these leftover ingredients: [${leftoverList}]. 
    Dietary preferences: [${(profile.dietaryPreferences || []).join(", ")}].
    Allergies: [${(profile.allergies || []).join(", ")}].
    Output a short catchy title (under 8 words), a friendly encouraging 2-sentence tip body, and 1 or 2 recipe names that use these leftovers.
    Provide the response strictly in JSON format matching the schema.`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "A catchy, short title of the tip, e.g. 'Use your leftover spinach today!'" },
            tip: { type: Type.STRING, description: "The actual advice, e.g. 'It's reaching its peak freshness. Perfect for tonight's side dish or a morning smoothie.'" },
            suggestedRecipes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "1 or 2 recipes that utilize this leftover"
            }
          },
          required: ["title", "tip"]
        }
      }
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json(parsed);
  } catch (error: any) {
    console.error("Error generating smart tip:", error);
    res.status(500).json({ error: error.message });
  }
});

// 2. POST /api/recipe/search - Discover & search dynamic recipes
app.post("/api/recipe/search", async (req, res) => {
  try {
    const { query, category, profile } = req.body;
    const client = getGeminiClient();

    if (!process.env.GEMINI_API_KEY) {
      // Return beautiful mock recipes in offline mode
      const mockRecipes = [
        {
          id: "r1",
          name: "Berry Acai Bowl",
          category: "Breakfast",
          time: "15 min",
          image: FOOD_IMAGES.acai,
          matchScore: 92,
          calories: 320,
          protein: 8,
          carbs: 65,
          fats: 6,
          ingredients: ["Acai berry pack", "Organic Almond Milk", "Frozen Strawberries", "Blueberries", "Hemp seeds", "Granola"],
          instructions: ["Blend acai packet with almond milk and frozen berries.", "Pour into a bowl and arrange toppings gracefully.", "Drizzle with honey and serve immediately."],
          description: "A vibrant, vitamin-packed smoothie bowl topped with sliced strawberries, fresh berries, chia seeds, and crunchy granola.",
          isFavorite: false,
          cost: 5.50
        },
        {
          id: "r2",
          name: "Quinoa Power Salad",
          category: "Lunch",
          time: "20 min",
          image: FOOD_IMAGES.quinoa,
          matchScore: 85,
          calories: 380,
          protein: 14,
          carbs: 45,
          fats: 12,
          ingredients: ["Quinoa", "Cherry Tomatoes", "Cucumber", "Feta Cheese", "Chickpeas", "Lemon dressing"],
          instructions: ["Rinse and cook quinoa.", "Chop cucumbers, tomatoes, and parsley.", "Toss together in a ceramic bowl with feta and dressing."],
          description: "A gourmet Mediterranean quinoa salad filled with fiber, roasted chickpeas, cherry tomatoes, cucumbers, and crumbled feta.",
          isFavorite: true,
          cost: 6.20
        },
        {
          id: "r3",
          name: "Lemon Herb Salmon",
          category: "Dinner",
          time: "35 min",
          image: FOOD_IMAGES.salmon,
          matchScore: 98,
          calories: 580,
          protein: 42,
          carbs: 10,
          fats: 28,
          ingredients: ["Salmon filet", "Asparagus spears", "Baby potatoes", "Fresh dill", "Lemon", "Grass-fed butter"],
          instructions: ["Preheat oven or grill.", "Season salmon with lemon juice, dill, garlic, salt, and pepper.", "Roast alongside asparagus and potatoes until golden brown."],
          description: "A pan-seared or roasted salmon fillet served on a bed of steamed asparagus and baby potatoes with lemon-herb butter.",
          isFavorite: false,
          cost: 14.50
        }
      ];

      // Filter based on category or search query
      let filtered = mockRecipes;
      if (category && category !== "For You") {
        const catLower = category.toLowerCase();
        if (catLower === "quick & easy") {
          filtered = mockRecipes.filter(r => r.time.includes("15") || r.time.includes("10") || r.time.includes("8"));
        } else if (catLower === "plant-based") {
          filtered = mockRecipes.filter(r => r.name.includes("Bowl") || r.name.includes("Salad"));
        }
      }
      if (query) {
        filtered = filtered.filter(r => r.name.toLowerCase().includes(query.toLowerCase()) || r.description.toLowerCase().includes(query.toLowerCase()));
      }
      return res.json(filtered);
    }

    const prompt = `Generate 4 personalized, highly appealing recipe ideas based on the user's requirements:
    - Search Query: "${query || ""}"
    - Filter Category: "${category || "For You"}"
    - User Profile: ${JSON.stringify(profile || {})}
    
    Make sure each recipe includes nutritional facts (calories, protein, carbs, fats), an estimate of preparation/cook time, and cost. 
    Ensure the recipes conform to the user's dietary preferences and avoid their allergies.
    The output should be JSON format matching the schema specified. Use descriptive and delicious explanations.`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING, description: "A unique short ID for the recipe, e.g. 'gen-1'" },
              name: { type: Type.STRING, description: "Elegant recipe name, e.g. 'Artisanal Poached Egg Toast'" },
              category: { type: Type.STRING, description: "Meal category: 'Breakfast', 'Lunch', or 'Dinner'" },
              time: { type: Type.STRING, description: "Preparation time, e.g., '15 min'" },
              matchScore: { type: Type.INTEGER, description: "Percentage match score based on user preferences and pantry, e.g. 95" },
              calories: { type: Type.INTEGER, description: "Total calories count" },
              protein: { type: Type.INTEGER, description: "Grams of protein" },
              carbs: { type: Type.INTEGER, description: "Grams of carbohydrates" },
              fats: { type: Type.INTEGER, description: "Grams of fat" },
              ingredients: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "List of precise ingredients with measurements"
              },
              instructions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Step by step preparation instructions"
              },
              description: { type: Type.STRING, description: "A short elegant description emphasizing the recipe's appeal" },
              cost: { type: Type.NUMBER, description: "Estimated grocery cost for the ingredients in dollars, e.g. 4.50" }
            },
            required: ["id", "name", "category", "time", "matchScore", "calories", "protein", "carbs", "fats", "ingredients", "instructions", "description", "cost"]
          }
        }
      }
    });

    const parsed = JSON.parse(response.text || "[]");
    
    // Enrich with hotlinked images where relevant
    const enriched = parsed.map((recipe: any) => {
      return {
        ...recipe,
        image: getFoodImage(recipe.name),
        isFavorite: false
      };
    });

    res.json(enriched);
  } catch (error: any) {
    console.error("Error generating recipe search:", error);
    res.status(500).json({ error: error.message });
  }
});

// 3. POST /api/planner/auto-fill - Generate a week plan
app.post("/api/planner/auto-fill", async (req, res) => {
  try {
    const { profile } = req.body;
    const client = getGeminiClient();

    if (!process.env.GEMINI_API_KEY) {
      // Offline mock data for weekly calendar plan
      const mockDays = [
        {
          dayName: "SUN",
          dateNumber: 12,
          meals: [
            { id: "s1", type: "LUNCH", customName: "Tahini Chickpea Bowl", calories: 420, protein: 18, carbs: 55, fats: 14, image: FOOD_IMAGES.tahini }
          ]
        },
        {
          dayName: "MON",
          dateNumber: 13,
          isToday: true,
          meals: [
            { id: "m1", type: "BREAKFAST", customName: "Greek Yogurt Parfait", calories: 320, protein: 15, carbs: 40, fats: 8 },
            { id: "m2", type: "LUNCH", customName: "Honey Glazed Salmon", calories: 580, protein: 42, carbs: 22, fats: 18, image: FOOD_IMAGES.honey_salmon }
          ]
        },
        {
          dayName: "TUE",
          dateNumber: 14,
          meals: [
            { id: "t1", type: "LUNCH", customName: "Tomato Soup & Melt", calories: 640, protein: 20, carbs: 75, fats: 24, image: FOOD_IMAGES.tomato },
            { id: "t2", type: "DINNER", customName: "Pasta Primavera", calories: 450, protein: 12, carbs: 68, fats: 10 }
          ]
        },
        {
          dayName: "WED",
          dateNumber: 15,
          meals: []
        },
        {
          dayName: "THU",
          dateNumber: 16,
          meals: [
            { id: "th1", type: "DINNER", customName: "Mango Shrimp Tacos", calories: 480, protein: 28, carbs: 45, fats: 12, image: FOOD_IMAGES.taco }
          ]
        },
        {
          dayName: "FRI",
          dateNumber: 17,
          meals: []
        },
        {
          dayName: "SAT",
          dateNumber: 18,
          meals: [
            { id: "sa1", type: "DINNER", customName: "Dinner Out", calories: 1200, protein: 45, carbs: 110, fats: 48 }
          ]
        }
      ];
      return res.json(mockDays);
    }

    const prompt = `Generate a complete weekly nutrition meal plan for SavorSmart. 
    User Profile: ${JSON.stringify(profile || {})}
    The target daily calories are ${profile?.dailyCaloriesTarget || 2000} kcal, daily protein target is ${profile?.dailyProteinTarget || 120}g.
    Provide a meal plan for 7 days (SUN 12, MON 13, TUE 14, WED 15, THU 16, FRI 17, SAT 18).
    For each day, suggest 1 to 2 distinct, highly matching meals (Breakfast, Lunch, or Dinner) with their exact calorie, protein, carb, and fat values.
    Dietary constraints: [${(profile?.dietaryPreferences || []).join(", ")}].
    Allergies to avoid: [${(profile?.allergies || []).join(", ")}].
    Output the exact array of 7 days matching the JSON schema.`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              dayName: { type: Type.STRING, description: "Three-letter day, e.g., 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'" },
              dateNumber: { type: Type.INTEGER, description: "The calendar date number e.g. 12, 13, 14, 15, 16, 17, 18" },
              isToday: { type: Type.BOOLEAN },
              meals: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING, description: "Short unique ID, e.g. 'm-breakfast'" },
                    type: { type: Type.STRING, description: "Meal Type: 'BREAKFAST', 'LUNCH', or 'DINNER'" },
                    customName: { type: Type.STRING, description: "Appetizing name of the meal, e.g. 'Honey Glazed Salmon'" },
                    calories: { type: Type.INTEGER },
                    protein: { type: Type.INTEGER },
                    carbs: { type: Type.INTEGER },
                    fats: { type: Type.INTEGER }
                  },
                  required: ["id", "type", "customName", "calories", "protein", "carbs", "fats"]
                }
              }
            },
            required: ["dayName", "dateNumber", "meals"]
          }
        }
      }
    });

    const parsed = JSON.parse(response.text || "[]");

    // Enrich with hotlinked images dynamically where applicable
    const enriched = parsed.map((day: any) => {
      const mealsWithImages = day.meals.map((meal: any) => {
        return {
          ...meal,
          image: getFoodImage(meal.customName)
        };
      });
      return {
        ...day,
        meals: mealsWithImages
      };
    });

    res.json(enriched);
  } catch (error: any) {
    console.error("Error generating week plan:", error);
    res.status(500).json({ error: error.message });
  }
});

// 4. POST /api/grocery/optimize - Group and provide cost-optimizations
app.post("/api/grocery/optimize", async (req, res) => {
  try {
    const { items, profile } = req.body;
    const client = getGeminiClient();

    if (!process.env.GEMINI_API_KEY) {
      // Offline mode optimization recommendation
      return res.json({
        savings: 4.50,
        tip: "Switch to store-brand extra virgin olive oil and bulk organic honeycrisp apples to save up to $4.50 this week with identical flavor profiles.",
        items: items || []
      });
    }

    const prompt = `Review this grocery shopping list: ${JSON.stringify(items || [])}. 
    User Profile: ${JSON.stringify(profile || {})}
    Suggest a smart, actionable grocery cost-saving substitution or optimization tip (e.g. 'Save $4.50 this week! Switch to store-brand olive oil for identical quality'). 
    Estimate how many dollars they would save with this single optimization.
    Return the response as a JSON object containing savings, the tip string, and a list of updated items.`;

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            savings: { type: Type.NUMBER, description: "Estimated dollar savings e.g. 4.50" },
            tip: { type: Type.STRING, description: "The actionable cost-saving/nutrition-optimizing tip" }
          },
          required: ["savings", "tip"]
        }
      }
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({
      savings: parsed.savings || 4.50,
      tip: parsed.tip || "Optimize your purchase by selecting pantry staples in bulk to save $4.50.",
      items: items || []
    });
  } catch (error: any) {
    console.error("Error optimizing grocery list:", error);
    res.status(500).json({ error: error.message });
  }
});

// Serve static assets or mount Vite dev server middleware
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
