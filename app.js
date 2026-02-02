const API_BASE = "https://hotelbooking.stepprojects.ge/api";

const get = (selector) => document.querySelector(selector);
const getAll = (selector) => document.querySelectorAll(selector);
const formatDate = (dateString) => {
    if(!dateString) return "";
    return new Date(dateString).toISOString().split('T')[0];
};

document.addEventListener("DOMContentLoaded", () => {
    const path = window.location.pathname;
    const page = path.split("/").pop(); 

    if (page === "index.html" || page === "") initHome();
    else if (page === "hotels.html") initHotels();
    else if (page === "rooms.html") initRooms();
    else if (page === "bookings.html") initBookings();
});

// 1. HOME PAGE
async function initHome() {
    try {
        const hotels = await fetchData("/Hotels/GetAll");
        const featured = hotels.slice(0, 3); 
        renderHotels(featured, "#favorites-container");
    } catch (error) {
        console.error("Home Load Error:", error);
    }
}

// 2. HOTELS PAGE
async function initHotels() {
    const container = get("#hotels-container");
    const cityFilter = get("#city-filter");
    const searchBtn = get(".btn-primary");

    let allHotels = [];

    try {
        allHotels = await fetchData("/Hotels/GetAll");
        
        try {
            const uniqueCities = [...new Set(allHotels.map(h => h.city))];
            uniqueCities.forEach(city => {
                const option = document.createElement("option");
                option.value = city;
                option.textContent = city;
                cityFilter.appendChild(option);
            });
        } catch(e) { console.log("City populate error", e); }

        renderHotels(allHotels, container);
    } catch (error) {
        container.innerHTML = `<p class="error">Failed to load hotels.</p>`;
    }

    searchBtn.addEventListener("click", () => {
        const selectedCity = cityFilter.value;
        const filtered = selectedCity 
            ? allHotels.filter(h => h.city === selectedCity)
            : allHotels;
        renderHotels(filtered, container);
    });
}

// 3. ROOMS PAGE
async function initRooms() {
    const container = get("#rooms-container");
    const typeFilter = get("#room-type");
    const minPrice = get("#price-min");
    const maxPrice = get("#price-max");
    const applyBtn = get(".btn-primary");
    const resetBtn = get(".btn-danger");

    const urlParams = new URLSearchParams(window.location.search);
    const hotelIdParam = urlParams.get('hotelId');

    let allRooms = [];

    try {
        const roomTypes = await fetchData("/Rooms/GetRoomTypes");
        roomTypes.forEach(type => {
            const option = document.createElement("option");
            option.value = type.id; 
            option.textContent = type.name;
            typeFilter.appendChild(option);
        });

        allRooms = await fetchData("/Rooms/GetAll");

        if (hotelIdParam) {
            allRooms = allRooms.filter(r => r.hotelId == hotelIdParam);
        }
        
        renderRooms(allRooms, container);
    } catch (error) {
        container.innerHTML = `<p class="error">Failed to load rooms.</p>`;
    }

    applyBtn.addEventListener("click", () => {
        let filtered = allRooms;

        if (typeFilter.value) {
            filtered = filtered.filter(r => r.roomTypeId == typeFilter.value);
        }
        if (minPrice.value) {
            filtered = filtered.filter(r => r.pricePerNight >= parseFloat(minPrice.value));
        }
        if (maxPrice.value) {
            filtered = filtered.filter(r => r.pricePerNight <= parseFloat(maxPrice.value));
        }
        
        renderRooms(filtered, container);
    });

    resetBtn.addEventListener("click", () => {
        typeFilter.value = "";
        minPrice.value = "";
        maxPrice.value = "";
        renderRooms(allRooms, container);
    });
}

// 4. BOOKINGS PAGE
async function initBookings() {
    const tbody = get("#bookings-table-body");
    const cityFilter = get("#booking-city-filter");
    
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">Loading bookings...</td></tr>`;

    try {
        const bookings = await fetchData("/Booking");
        const rooms = await fetchData("/Rooms/GetAll");
        const hotels = await fetchData("/Hotels/GetAll");

        const roomMap = {}; 
        rooms.forEach(r => roomMap[r.id] = r);

        const hotelMap = {};
        hotels.forEach(h => hotelMap[h.id] = h);

        const enrichedBookings = bookings.map(b => {
            const room = roomMap[b.roomID]; 
            const hotel = room ? hotelMap[room.hotelId] : null;

            return {
                ...b,
                roomName: room ? room.name : "Unknown Room",
                hotelName: hotel ? hotel.name : "Unknown Hotel",
                city: hotel ? hotel.city : "Unknown City",
                price: b.totalPrice || (room ? room.pricePerNight : 0)
            };
        });

        if (cityFilter) {
            const uniqueCities = [...new Set(enrichedBookings.map(b => b.city))];
            cityFilter.innerHTML = '<option value="">All Cities</option>';
            uniqueCities.forEach(city => {
                const option = document.createElement("option");
                option.value = city;
                option.textContent = city;
                cityFilter.appendChild(option);
            });

            cityFilter.addEventListener("change", () => {
                const city = cityFilter.value;
                const filtered = city 
                    ? enrichedBookings.filter(b => b.city === city)
                    : enrichedBookings;
                renderBookingsTable(filtered, tbody);
            });
        }

        renderBookingsTable(enrichedBookings, tbody);

    } catch (error) {
        console.error(error);
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">No bookings found.</td></tr>`;
    }
}

async function fetchData(endpoint) {
    const res = await fetch(`${API_BASE}${endpoint}`);
    if (!res.ok) throw new Error(`API Error: ${res.status}`);
    return await res.json();
}

async function createBooking(data) {
    const res = await fetch(`${API_BASE}/Booking`, {
        method: "POST",
        headers: { 
            "Content-Type": "application/json",
            "accept": "*/*"
        },
        body: JSON.stringify(data)
    });
    
    if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || "Booking Creation Failed");
    }
    return true; 
}

async function deleteBooking(id) {
    const res = await fetch(`${API_BASE}/Booking/${id}`, { 
        method: "DELETE",
        headers: {
            "accept": "*/*"
        }
    });

    if (!res.ok) {
        const errorText = await res.text();
        throw new Error(errorText || "Deletion failed on server");
    }
    return true;
}

function renderHotels(hotels, selector) {
    const container = typeof selector === 'string' ? get(selector) : selector;
    if (!container) return;
    container.innerHTML = "";
    
    hotels.forEach(h => {
        const img = h.featuredImage || "https://via.placeholder.com/300";
        const div = document.createElement("div");
        div.className = "card";
        div.innerHTML = `
            <img src="${img}" class="card-img" alt="${h.name}">
            <div class="card-body">
                <h3 class="card-title">${h.name}</h3>
                <p class="card-info">City: ${h.city}</p>
                <a href="rooms.html?hotelId=${h.id}" class="btn btn-primary">View Rooms</a>
            </div>
        `;
        container.appendChild(div);
    });
}

function renderRooms(rooms, selector) {
    const container = typeof selector === 'string' ? get(selector) : selector;
    if (!container) return;
    container.innerHTML = "";

    rooms.forEach(r => {
        const img = r.images?.[0]?.source || "https://via.placeholder.com/300";
        const div = document.createElement("div");
        div.className = "card";
        div.innerHTML = `
            <img src="${img}" class="card-img" alt="${r.name}">
            <div class="card-body">
                <h3 class="card-title">${r.name}</h3>
                <p class="card-info">Max Guests: ${r.maximumGuests}</p>
                <div class="card-price">$${r.pricePerNight} / night</div>
                <button class="btn btn-primary btn-book" 
                    data-id="${r.id}" data-price="${r.pricePerNight}" data-name="${r.name}">
                    Book Now
                </button>
            </div>
        `;
        container.appendChild(div);
    });

    container.querySelectorAll(".btn-book").forEach(btn => {
        btn.addEventListener("click", e => {
            const { id, name, price } = e.target.dataset;
            openBookingModal(id, name, price);
        });
    });
}

function renderBookingsTable(bookings, tbody) {
    tbody.innerHTML = "";
    if (!bookings.length) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center">No bookings.</td></tr>`;
        return;
    }

    bookings.forEach(b => {
        const row = document.createElement("tr");
        row.innerHTML = `
            <td>
                <strong>${b.hotelName}</strong><br>
                <small>${b.city}</small>
            </td>
            <td>${b.roomName}</td>
            <td>
                ${b.customerName || 'Guest'}<br>
                <small>${b.customerPhone || '-'}</small>
            </td>
            <td>${formatDate(b.checkInDate)} - ${formatDate(b.checkOutDate)}</td>
            <td><strong>$${b.price || b.totalPrice}</strong></td>
            <td>
                <button class="btn btn-danger btn-cancel" data-id="${b.id}">Cancel</button>
            </td>
        `;
        tbody.appendChild(row);
    });

    tbody.querySelectorAll(".btn-cancel").forEach(btn => {
        btn.addEventListener("click", async e => {
            if(confirm("Are you sure you want to cancel this booking?")) {
                const btn = e.target;
                const id = btn.getAttribute("data-id");
                
                try {
                    btn.textContent = "Processing...";
                    btn.disabled = true;

                    await deleteBooking(id);
                    alert("Booking cancelled successfully.");
                    initBookings();
                } catch(err) {
                    alert("Error: " + err.message);
                    btn.textContent = "Cancel";
                    btn.disabled = false;
                }
            }
        });
    });
}

function openBookingModal(roomId, roomName, price) {
    let modal = document.getElementById("booking-modal");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "booking-modal";
        modal.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100%; height: 100%;
            background: rgba(0,0,0,0.6); display: flex; justify-content: center; align-items: center; z-index: 2000;
        `;
        modal.innerHTML = `
            <div style="background:white; padding:2rem; border-radius:12px; width:400px; max-width:90%; position:relative;">
                <h2 style="color:var(--primary-color); margin-bottom:1rem;">Confirm Booking</h2>
                <p id="m-info" style="margin-bottom:1rem; color:#666;"></p>
                <form id="b-form" style="display:flex; flex-direction:column; gap:10px;">
                    <input type="hidden" id="m-id">
                    <input type="text" id="m-name" placeholder="Full Name" required style="padding:10px; border:1px solid #ccc; border-radius:6px;">
                    <input type="tel" id="m-phone" placeholder="Phone" required style="padding:10px; border:1px solid #ccc; border-radius:6px;">
                    
                    <label style="font-size:0.9rem; font-weight:600;">Check In</label>
                    <input type="date" id="m-in" required style="width:100%; padding:8px; border:1px solid #ccc; border-radius:6px;">
                    
                    <label style="font-size:0.9rem; font-weight:600;">Check Out</label>
                    <input type="date" id="m-out" required style="width:100%; padding:8px; border:1px solid #ccc; border-radius:6px;">
                    
                    <div style="display:flex; gap:10px; margin-top:10px;">
                        <button type="submit" class="btn btn-primary">Book</button>
                        <button type="button" id="m-close" class="btn btn-danger" style="background:#999;">Close</button>
                    </div>
                </form>
            </div>
        `;
        document.body.appendChild(modal);
        
        get("#m-close").addEventListener("click", () => modal.remove());
        
        get("#b-form").addEventListener("submit", async e => {
            e.preventDefault();
            
            const checkIn = new Date(get("#m-in").value);
            const checkOut = new Date(get("#m-out").value);

            if (checkOut <= checkIn) {
                alert("Invalid Dates: Check-out must be at least one day after Check-in.");
                return;
            }

            const payload = {
                roomID: parseInt(get("#m-id").value),
                customerName: get("#m-name").value,
                customerPhone: get("#m-phone").value,
                checkInDate: checkIn.toISOString(),
                checkOutDate: checkOut.toISOString(),
                totalPrice: 0, 
                isConfirmed: true,
                customerId: "guest" 
            };

            try {
                await createBooking(payload);
                alert("Booking Confirmed!");
                modal.remove();
                if(window.location.href.includes("bookings")) initBookings();
            } catch(err) {
                alert("Booking Failed: " + err.message);
            }
        });
    }

    get("#m-id").value = roomId;
    get("#m-info").innerText = `${roomName} - $${price}/night`;
    document.body.appendChild(modal);
}