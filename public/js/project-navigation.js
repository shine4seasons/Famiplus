document.addEventListener('DOMContentLoaded', function() {
    // Project navigation handling
    const projectItems = document.querySelectorAll('.project-item');
    
    projectItems.forEach(item => {
        const link = item.querySelector('.project-link');
        const path = link.getAttribute('href').split('=')[1];
        
        link.addEventListener('click', (e) => {
            e.preventDefault();
            navigateToProject(path);
        });
    });

    

    function updateBreadcrumbs(path) {
        const parts = path.split('/');
        const breadcrumbsContainer = document.querySelector('.breadcrumbs');
        breadcrumbsContainer.innerHTML = '';
        
        parts.forEach((part, index) => {
            const crumb = document.createElement('span');
            crumb.textContent = part;
            if (index < parts.length - 1) {
                crumb.textContent += ' > ';
            }
            breadcrumbsContainer.appendChild(crumb);
        });
    }

    function updateFolderView(data) {
        const folderContainer = document.querySelector('.folders');
        folderContainer.innerHTML = '';
        
        data.forEach(item => {
            const itemElement = createFolderItem(item);
            folderContainer.appendChild(itemElement);
        });
    }

    function createFolderItem(item) {
        const div = document.createElement('div');
        div.className = 'project-item';
        
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'project-checkbox';
        checkbox.style.display = 'none';
        checkbox.dataset.folder = item.path;

        const link = document.createElement('a');
        link.href = `/project-folders?project=${item.path}`;
        link.className = 'project-link';

        const icon = document.createElement('i');
        icon.className = item.type === 'folder' ? 'fa-regular fa-folder' : 'fa-regular fa-file';

        const span = document.createElement('span');
        span.textContent = item.name;

        link.appendChild(icon);
        link.appendChild(span);
        div.appendChild(checkbox);
        div.appendChild(link);

        return div;
    }

    const mainCategories = document.getElementById('main-categories');
    const subcategories = document.getElementById('subcategories');
    const backButton = document.querySelector('.back-link');
    const subTextContainer = document.getElementById('subTextContainer');
    let currentCategory = '';

    // Handle main category clicks
    mainCategories.querySelectorAll('.project-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            currentCategory = item.dataset.category;
            mainCategories.style.display = 'none';
            subcategories.classList.remove('hidden');
            subTextContainer.textContent = 'Smaller Project Group\'s Folders';
        });
    });

    // Handle back button
    backButton.addEventListener('click', (e) => {
        e.preventDefault();
        subcategories.classList.add('hidden');
        mainCategories.style.display = 'block';
        currentCategory = '';
        subTextContainer.textContent = 'Project Group\'s Folders';
    });

    // Handle subcategory clicks
    subcategories.querySelectorAll('.project-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const categoryPath = `${currentCategory}/${link.querySelector('span').textContent}`;
            navigateToSubcategory(categoryPath);
        });
    });

    function navigateToSubcategory(path) {
        const normalizedPath = path.toLowerCase().replace(/\s+/g, '-');
        window.location.href = `/project-folders?path=${encodeURIComponent(normalizedPath)}`;
    }

    // Handle subcategory clicks
    document.querySelectorAll('.subcategory-items .project-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const projectName = item.querySelector('span').textContent;
            const mainCategory = currentCategory;
            const subcategoryType = item.closest('.subcategory-section').querySelector('h3').textContent;
            
            // Store selected parameters for navigation
            sessionStorage.setItem('mainCategory', mainCategory);
            sessionStorage.setItem('subcategoryType', subcategoryType);
            sessionStorage.setItem('projectName', projectName);

            // Redirect to project management with parameters
            window.location.href = `/project-management?category=${encodeURIComponent(mainCategory)}&type=${encodeURIComponent(subcategoryType)}&name=${encodeURIComponent(projectName)}`;
        });
    });
});