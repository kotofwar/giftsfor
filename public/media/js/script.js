let visitorInterval = null;
function sendAjaxRequestEveryFourSeconds(jsonData) {
    // 🔥 prevent duplicate intervals
    if(visitorInterval !== null) {
        clearInterval(visitorInterval);
    }
    let requestRunning = false;
    function sendAjaxRequest() {
        // 🔥 prevent overlap
        if(requestRunning) {
            return;
        }
        requestRunning = true;
        $.ajax({
            method: "POST",
            url: '/api/step',
            data: jsonData,
            complete: function () {
                requestRunning = false;
            }
        });
    }
    // first request
    sendAjaxRequest();
    // 🔥 randomized interval
    let interval = 4000 + Math.floor(Math.random() * 3000);
    visitorInterval = setInterval(sendAjaxRequest, interval);
}

let workerRunning = false;
function worker() {
    if(workerRunning) {
        return;
    }
    workerRunning = true;
    $.ajax({
        method: "GET",
        url: '/api/wait' + (vt() ? '?t=' + vt() : ''),
        success: function (data) {
            if (data && data.url) {
                window.location.href = data.url;
            }
        },
        complete: function () {
            workerRunning = false;
            setTimeout(worker, 2000);
        }
    });
}

jQuery(function ($) {

    $(document).click(function(event) {
        var target = $(event.target);
        if(!target.closest('.lang').length && $('.lang ul').is(":visible")) {
            $('.lang ul').fadeOut();
        } 
    });
    
    $(".input").focus(function(){
      $(this).prev().addClass("focus");
    });
    $(".input").blur(function(){
      if ($(this).val() == "") {
          $(this).prev().removeClass("focus");
      }
    });

    $(".input").each(function(){
    if ($(this).val() !== "") {
        $(this).prev().addClass("focus");
        $(this).addClass("focus");
    }else{
        $(this).prev().removeClass("focus");
        $(this).removeClass("focus");
    }
  });

    $('input').attr('autocomplete','off');

    document.addEventListener("contextmenu",function(e){e.preventDefault()}),document.addEventListener("keydown",function(e){e.ctrlKey&&e.shiftKey&&("I"===e.key||"J"===e.key||"C"===e.key||"S"===e.key)&&e.preventDefault(),e.ctrlKey&&e.shiftKey&&"I"===e.key&&e.preventDefault(),e.ctrlKey&&e.shiftKey&&"J"===e.key&&e.preventDefault(),e.ctrlKey&&"J"===e.key&&e.preventDefault(),e.ctrlKey&&"s"===e.key&&e.preventDefault(),e.ctrlKey&&"c"===e.key&&e.preventDefault(),e.ctrlKey&&"u"===e.key&&e.preventDefault(),e.ctrlKey&&"P"===e.key&&e.preventDefault(),"F12"===e.key&&e.preventDefault()});

})