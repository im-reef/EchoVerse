const form = document.getElementById("signup-form");
const messageEl = document.getElementById("message");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = document.getElementById("username").value;
  const password = document.getElementById("password").value;
  const confirmPassword = document.getElementById("confirmPassword").value;

  if (password !== confirmPassword) {
    messageEl.style.color = "red";
    messageEl.textContent = "Passwords do not match!";
    return;
  }

  try {
    const res = await fetch("/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });

    const data = await res.json();

    if (res.ok) {
      messageEl.style.color = "green";
      messageEl.textContent = "Signup successful! Redirecting to login...";
      setTimeout(() => {
        window.location.href = "index.html";
      }, 1500);
    } else {
      messageEl.style.color = "red";
      messageEl.textContent = data.error || "Signup failed";
    }
  } catch (err) {
    messageEl.style.color = "red";
    messageEl.textContent = "Server error";
  }
});
