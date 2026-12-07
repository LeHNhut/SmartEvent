document.querySelectorAll('[data-demo]').forEach((button) => {
    button.addEventListener('click', () => {
        const form = document.querySelector('#login-form');
        form.elements.email.value = button.dataset.demo + '@smartevent.test';
        form.elements.password.value = 'SmartEvent@123';
        form.requestSubmit();
    });
});
