const submitButton = document.querySelector("#submitWork");
const submitMessage = document.querySelector("#submitMessage");

if (submitButton) {
  submitButton.addEventListener("click", () => {
    submitMessage.textContent = "Работата е предадена успешно! Това е демо съобщение.";
    submitMessage.style.color = "#3437c6";
    submitMessage.style.fontWeight = "800";
  });
}

document.querySelectorAll(".course-card, .card, .list-item").forEach((card) => {
  card.addEventListener("mouseenter", () => {
    card.style.transition = "transform .2s ease";
  });
});
