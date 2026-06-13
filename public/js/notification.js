function showNotification(message, type = 'info') {
    const notification = document.getElementById('notificationMessage');
    if (!notification) return;

    notification.textContent = message;
    notification.className = `notification ${type}`;
    notification.style.display = 'block';

    // Animate the notification
    notification.style.animation = 'fadeIn 0.3s ease-in';
    
    // Auto-hide after 3 seconds
    setTimeout(() => {
        notification.style.animation = 'fadeOut 0.3s ease-out';
        setTimeout(() => {
            notification.style.display = 'none';
        }, 300);
    }, 3000);
}

function hideModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.display = 'none';
    }
}

// Export both functions
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { showNotification, hideModal };
}
