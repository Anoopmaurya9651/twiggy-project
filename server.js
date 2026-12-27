const express = require("express");
const cors = require("cors");
const path = require("path");

const restaurants = require("./dataset/twiggy_genie_v1/restaurants.json");
const dishes = require("./dataset/twiggy_genie_v1/dishes.json");
const intents = require("./dataset/twiggy_genie_v1/intents.json");

const app = express();
const port = process.env.PORT || 3000;
const cart = new Map();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (_req, res) => res.json({
  status: "ok",
  restaurants: restaurants.length,
  dishes: dishes.length,
  intents: intents.length
}));

app.get("/api/restaurants", (req, res) => {
  const city = req.query.city?.toLowerCase();
  const cuisine = req.query.cuisine?.toLowerCase();
  const openOnly = req.query.open === "true";
  const vegOnly = req.query.veg === "true";
  let results = restaurants.filter((restaurant) => {
    if (city && restaurant.city.toLowerCase() !== city) return false;
    if (cuisine && !restaurant.cuisine.toLowerCase().includes(cuisine)) return false;
    if (openOnly && !restaurant.is_open) return false;
    if (vegOnly && !dishes.some((dish) => dish.restaurant_id === restaurant.id && dish.veg_type === "veg")) return false;
    return true;
  });
  res.json(results);
});

app.get("/api/restaurants/:id", (req, res) => {
  const restaurant = restaurants.find((item) => item.id.toLowerCase() === req.params.id.toLowerCase());
  if (!restaurant) return res.status(404).json({ error: "Restaurant not found" });
  res.json(restaurant);
});

function menuForRestaurant(restaurantId) {
  return dishes.filter((dish) => dish.restaurant_id.toLowerCase() === restaurantId.toLowerCase());
}

app.get("/api/restaurants/:id/menu", (req, res) => {
  const restaurant = restaurants.find((item) => item.id.toLowerCase() === req.params.id.toLowerCase());
  if (!restaurant) return res.status(404).json({ error: "Restaurant not found" });
  res.json({ restaurant, dishes: menuForRestaurant(restaurant.id) });
});

app.get("/api/dishes", (req, res) => {
  const city = req.query.city?.toLowerCase();
  const restaurantIds = city
    ? new Set(restaurants.filter((r) => r.city.toLowerCase() === city).map((r) => r.id))
    : null;
  let results = dishes.filter((dish) => !restaurantIds || restaurantIds.has(dish.restaurant_id));

  if (req.query.veg === "true") results = results.filter((dish) => dish.veg_type === "veg");
  if (req.query.jain === "true") results = results.filter((dish) => dish.jain_friendly);
  if (req.query.search) {
    const search = req.query.search.toLowerCase();
    results = results.filter((dish) => dish.name.toLowerCase().includes(search));
  }
  if (req.query.maxPrice) results = results.filter((dish) => dish.price <= Number(req.query.maxPrice));
  if (req.query.allergens) {
    const blocked = String(req.query.allergens).split(",").map((item) => item.trim().toLowerCase());
    results = results.filter((dish) => !dish.allergens.some((allergen) => blocked.includes(allergen.toLowerCase())));
  }
  res.json(results.slice(0, Number(req.query.limit) || 100));
});

app.get("/api/dishes/:id", (req, res) => {
  const dish = dishes.find((item) => item.id.toLowerCase() === req.params.id.toLowerCase());
  if (!dish) return res.status(404).json({ error: "Dish not found" });
  res.json(dish);
});

app.get("/api/intents", (_req, res) => res.json(intents));

app.get("/api/cart", (_req, res) => {
  const items = [...cart.values()].map((item) => {
    const dish = dishes.find((entry) => entry.id === item.dishId);
    return dish ? { ...dish, quantity: item.quantity } : null;
  }).filter(Boolean);
  res.json({ items, total: items.reduce((sum, item) => sum + item.price * item.quantity, 0) });
});

app.post(["/api/cart/add", "/api/cart/items", "/add_to_cart"], (req, res) => {
  const dishId = req.body.dishId || req.body.dish_id;
  const quantity = Math.max(1, Number(req.body.quantity) || 1);
  const dish = dishes.find((item) => item.id.toLowerCase() === String(dishId).toLowerCase());
  if (!dish) return res.status(404).json({ error: "Dish not found" });
  const restaurant = restaurants.find((item) => item.id === dish.restaurant_id);
  if (!restaurant?.is_open) return res.status(409).json({ error: "Restaurant is currently closed" });

  const existing = cart.get(dish.id);
  cart.set(dish.id, { dishId: dish.id, quantity: (existing?.quantity || 0) + quantity });
  res.status(201).json({ ok: true, dish, quantity: cart.get(dish.id).quantity });
});

app.delete("/api/cart/items/:dishId", (req, res) => {
  cart.delete(req.params.dishId.toUpperCase());
  res.json({ ok: true });
});

app.post("/api/cart/clear", (_req, res) => {
  cart.clear();
  res.json({ ok: true });
});

app.post(["/api/orders", "/api/place-order", "/place_order"], (req, res) => {
  const items = [...cart.values()];
  if (!items.length) return res.status(400).json({ error: "Cart is empty" });
  if (req.body.confirmed !== true) {
    return res.status(202).json({ requiresConfirmation: true, message: "Please confirm your order before placement." });
  }

  const detailed = items.map((item) => dishes.find((dish) => dish.id === item.dishId)).filter(Boolean);
  const total = detailed.reduce((sum, dish) => sum + dish.price * (cart.get(dish.id)?.quantity || 1), 0);
  const maxPrep = Math.max(...detailed.map((dish) => dish.prep_minutes));
  const order = {
    id: `TW-${Date.now().toString().slice(-8)}`,
    items: detailed.map((dish) => ({ dishId: dish.id, name: dish.name, quantity: cart.get(dish.id).quantity, price: dish.price })),
    total,
    etaMinutes: maxPrep + 15,
    status: "confirmed"
  };
  cart.clear();
  res.status(201).json(order);
});

app.get(["/api/get_menu", "/get_menu"], (req, res) => {
  const restaurantId = req.query.restaurantId || req.query.restaurant_id;
  if (!restaurantId) return res.status(400).json({ error: "restaurantId is required" });
  req.params.id = restaurantId;
  const restaurant = restaurants.find((item) => item.id.toLowerCase() === restaurantId.toLowerCase());
  if (!restaurant) return res.status(404).json({ error: "Restaurant not found" });
  res.json({ restaurant, dishes: menuForRestaurant(restaurant.id) });
});

app.get("*splat", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(port, () => {
  console.log(`Twiggy is running at http://localhost:${port}`);
});
