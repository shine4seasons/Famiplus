async function addCategory() {
    const categoryName = document.getElementById('newCategoryName').value.trim();
    if (!categoryName) {
        showNotification('Please enter a category name', 'error');
        return;
    }

    try {
        const response = await fetch('/add-category', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: categoryName })
        });

        const data = await response.json();
        if (response.ok) {
            showNotification('Category added successfully', 'success');
            document.getElementById('newCategoryName').value = '';
            refreshCategoryList();
        } else {
            showNotification(data.message || 'Error adding category', 'error');
        }
    } catch (error) {
        showNotification('Error adding category', 'error');
    }
}

function deleteCategory(categoryId) {
    const confirmDialog = document.getElementById('confirmDialog');
    const confirmTitle = document.getElementById('confirmTitle');
    const confirmMessage = document.getElementById('confirmMessage');
    const confirmYes = document.getElementById('confirmYes');
    const confirmNo = document.getElementById('confirmNo');

    confirmTitle.textContent = 'Delete Category';
    confirmMessage.textContent = 'Are you sure you want to delete this category?';
    confirmDialog.style.display = 'block';

    confirmYes.onclick = async () => {
        try {
            const response = await fetch(`/delete-category/${categoryId}`, {
                method: 'DELETE'
            });

            if (response.ok) {
                showNotification('Category deleted successfully', 'success');
                loadCategories(); // Refresh the category list
            } else {
                showNotification('Failed to delete category', 'error');
            }
        } catch (error) {
            console.error('Error:', error);
            showNotification('Error deleting category', 'error');
        }
        confirmDialog.style.display = 'none';
    };

    confirmNo.onclick = () => {
        confirmDialog.style.display = 'none';
    };
}

async function refreshCategoryList() {
    try {
        const response = await fetch('/get-categories');
        const categories = await response.json();
        const categoryList = document.getElementById('categoryList');
        
        categoryList.innerHTML = categories.map(category => `
            <div class="category-item">
                <span>${category.name}</span>
                <button onclick="deleteCategory('${category._id}')" 
                        class="btn btn-delete"
                        ${isPredefinedCategory(category.name) ? 'disabled' : ''}>
                    Delete
                </button>
            </div>
        `).join('');
    } catch (error) {
        showNotification('Error refreshing categories', 'error');
    }
}

function isPredefinedCategory(name) {
    const predefinedCategories = [
        'PROJECTS UNDER RESEARCH',
        'PROJECTS IN PREPARATION',
        'ONGOING INVESTMENT PROJECTS',
        'OPERATING INVESTMENT PROJECTS'
    ];
    return predefinedCategories.includes(name);
}

// Initialize category list on page load
document.addEventListener('DOMContentLoaded', refreshCategoryList);
