const form = document.getElementById("auth-form");
const toggleLink = document.getElementById("toggle-link");
const formTitle = document.getElementById("form-title");
const submitBtn = document.getElementById("submit-btn");
const messageEl = document.getElementById("message");

let isLogin = true; // default mode

// Toggle Login / Signup
toggleLink.addEventListener("click", (e) => {
  e.preventDefault();
  isLogin = !isLogin;
  formTitle.textContent = isLogin ? "Login" : "Sign Up";
  submitBtn.textContent = isLogin ? "Login" : "Sign Up";
  toggleLink.textContent = isLogin ? "Sign Up" : "Login";
  document.getElementById("toggle-text").firstChild.textContent = 
    isLogin ? "Don’t have an account? " : "Already have an account? ";
});

// Handle form submit
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = document.getElementById("username").value;
  const password = document.getElementById("password").value;

  try {
    const res = await fetch(isLogin ? "/login" : "/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });

    const data = await res.json();

    if (res.ok) {
      messageEl.style.color = "green";
      messageEl.textContent = isLogin 
        ? "Login successful! Redirecting..." 
        : "Signup successful! You can login now.";
      
      if (isLogin) {
        localStorage.setItem("token", data.token); // save JWT
        setTimeout(() => {
          window.location.href = "/chat.html"; // redirect to chat
        }, 1000);
      }
    } else {
      messageEl.style.color = "red";
      messageEl.textContent = data.error || "Something went wrong";
    }
  } catch (err) {
    messageEl.style.color = "red";
    messageEl.textContent = "Server error";
  }
});
