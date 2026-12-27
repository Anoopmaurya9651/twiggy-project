const state = { city: "Bengaluru", cuisine: null, filter: "all", restaurants: [] };
const grid = document.querySelector("#restaurantGrid");
const cuisineRow = document.querySelector("#cuisineRow");

const cuisineCards = [
  ["🍛","Biryani"],["🥘","North Indian"],["🥞","South Indian"],["🍜","Chinese"],
  ["🥗","Healthy"],["🍰","Desserts"]
];

function iconForCuisine(cuisine) {
  const icons = { "Biryani":"🍛","North Indian":"🍲","South Indian":"🥞","Chinese":"🍜","Healthy":"🥗","Desserts":"🍰","Street Food":"🥙" };
  return icons[cuisine] || "🍽️";
}

function renderCuisines() {
  cuisineRow.innerHTML = cuisineCards.map(([icon,name]) => `
    <button class="cuisine-card" type="button" data-cuisine="${name}">
      <span class="cuisine-image">${icon}</span><strong>${name}</strong>
    </button>`).join("");
}

async function loadRestaurants() {
  const params = new URLSearchParams({ city: state.city });
  if (state.filter === "open") params.set("open","true");
  if (state.filter === "veg") params.set("veg","true");
  if (state.cuisine) params.set("cuisine", state.cuisine);
  const res = await fetch(`/api/restaurants?${params}`);
  let restaurants = await res.json();
  if (state.filter === "top") restaurants = restaurants.filter(r => r.rating >= 4.5);
  state.restaurants = restaurants;
  renderRestaurants(restaurants);
}

function renderRestaurants(restaurants) {
  if (!restaurants.length) {
    grid.innerHTML = `<div class="restaurant-card" style="grid-column:1/-1;padding:40px;text-align:center">No restaurants match this filter.</div>`;
    return;
  }
  grid.innerHTML = restaurants.map(r => `
    <article class="restaurant-card" data-id="${r.id}">
      <div class="restaurant-visual">${iconForCuisine(r.cuisine)}
        ${r.is_open ? "" : '<span class="closed">Closed</span>'}
        <span class="rating"><span>★</span> ${r.rating}</span>
      </div>
      <div class="restaurant-info">
        <h3>${r.name}</h3>
        <div class="meta"><span>${r.cuisine} · ₹₹</span><span>${r.open_hours}</span></div>
      </div>
    </article>`).join("");
}

async function openMenu(restaurantId) {
  const res = await fetch(`/api/restaurants/${restaurantId}/menu`);
  if (!res.ok) return;
  const data = await res.json();
  document.querySelector("#menuContent").innerHTML = `
    <div class="menu-header"><p>${data.restaurant.cuisine} · ${data.restaurant.city}</p><h2>${data.restaurant.name}</h2></div>
    <div class="menu-list">${data.dishes.map(d => `
      <div class="menu-item">
        <div><h3>${d.name}</h3><p>${d.veg_type === "veg" ? "● Veg" : "● Non-veg"} · ${d.spice_level >= 4 ? "Spicy" : "Mild"} · ★ ${d.rating}</p><strong>₹${d.price}</strong></div>
        <button type="button" data-dish="${d.id}" ${data.restaurant.is_open ? "" : "disabled"}>ADD</button>
      </div>`).join("")}</div>`;
  document.querySelector("#menuDialog").showModal();
}

async function refreshCart() {
  const res = await fetch("/api/cart");
  const cart = await res.json();
  document.querySelector("#cartCount").textContent = cart.items.reduce((sum,item) => sum + item.quantity,0);
  document.querySelector("#cartTotal").textContent = `₹${cart.total}`;
  document.querySelector("#cartItems").innerHTML = cart.items.length ? cart.items.map(item => `
    <div class="cart-row"><span class="cart-row-icon">${item.veg_type === "veg" ? "🥬" : "🍗"}</span>
      <div><strong>${item.name}</strong><small>Qty ${item.quantity}</small></div><b>₹${item.price * item.quantity}</b></div>`).join("") :
    `<div class="cart-empty"><div style="font-size:44px">🛍️</div><strong>Your cart is empty</strong><p>Add something delicious.</p></div>`;
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message; toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2200);
}

grid.addEventListener("click", e => {
  const card = e.target.closest(".restaurant-card");
  if (card) openMenu(card.dataset.id);
});
cuisineRow.addEventListener("click", e => {
  const card = e.target.closest(".cuisine-card");
  if (!card) return;
  state.cuisine = card.dataset.cuisine;
  document.querySelectorAll(".cuisine-card").forEach(c => c.classList.remove("active"));
  card.classList.add("active");
  loadRestaurants();
});
document.querySelector("#filterChips").addEventListener("click", e => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  document.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
  chip.classList.add("active");
  state.filter = chip.dataset.filter;
  state.cuisine = state.filter === "veg" ? null : state.cuisine;
  loadRestaurants();
});
document.querySelector("#menuContent").addEventListener("click", async e => {
  const button = e.target.closest("[data-dish]");
  if (!button) return;
  const res = await fetch("/api/cart/add",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({dishId:button.dataset.dish,quantity:1})});
  if (res.ok) { button.textContent="ADDED"; refreshCart(); showToast("Added to your cart"); }
  else showToast("Could not add this item");
});

document.querySelector("#cartButton").addEventListener("click",()=>{document.querySelector("#cartPanel").classList.add("open");document.querySelector("#overlay").classList.add("open");document.querySelector("#cartPanel").setAttribute("aria-hidden","false");});
function closeCart(){document.querySelector("#cartPanel").classList.remove("open");document.querySelector("#overlay").classList.remove("open");document.querySelector("#cartPanel").setAttribute("aria-hidden","true");}
document.querySelector("#closeCart").addEventListener("click",closeCart); document.querySelector("#overlay").addEventListener("click",closeCart);
document.querySelector("#closeMenu").addEventListener("click",()=>document.querySelector("#menuDialog").close());
document.querySelector("#focusSearch").addEventListener("click",()=>document.querySelector("#searchInput").focus());
document.querySelector("#searchInput").addEventListener("input",e=>{
  const search=e.target.value.toLowerCase();
  renderRestaurants(state.restaurants.filter(r => r.name.toLowerCase().includes(search) || r.cuisine.toLowerCase().includes(search)));
});
document.querySelector("#checkoutButton").addEventListener("click",async()=>{
  const res=await fetch("/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirmed:true})});
  if(res.ok){const order=await res.json();closeCart();refreshCart();showToast(`Order ${order.id} confirmed · ${order.etaMinutes} min`);}
  else showToast("Add an item before checkout");
});

renderCuisines(); loadRestaurants(); refreshCart();
