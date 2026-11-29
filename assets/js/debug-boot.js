/*! Development diagnostics boot — only loaded when ?debug=1 on localhost. */
(function (global) {
  var store = global.__PP_DEBUG__ || (global.__PP_DEBUG__ = {
    boot: Date.now(),
    errors: [],
    rejections: [],
    csp: [],
    failed: [],
    notes: []
  });

  function push(list, item, limit) {
    list.push(item);
    if (list.length > (limit || 40)) list.shift();
  }

  global.addEventListener('error', function (event) {
    push(store.errors, {
      type: 'error',
      message: event.message || String(event.error || 'error'),
      source: event.filename || '',
      line: event.lineno || 0,
      col: event.colno || 0,
      at: Date.now()
    });
  });

  global.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    push(store.rejections, {
      message: reason && reason.message ? reason.message : String(reason),
      at: Date.now()
    });
  });

  if (global.ReportingObserver) {
    try {
      var observer = new ReportingObserver(function (reports) {
        reports.forEach(function (report) {
          if (report.type === 'csp-violation') {
            push(store.csp, {
              body: report.body || {},
              at: Date.now()
            });
          }
        });
      }, { buffered: true });
      observer.observe();
    } catch (error) {
      store.notes.push('ReportingObserver unavailable: ' + error);
    }
  }

  document.addEventListener('securitypolicyviolation', function (event) {
    push(store.csp, {
      effectiveDirective: event.effectiveDirective,
      violatedDirective: event.violatedDirective,
      blockedURI: event.blockedURI,
      originalPolicy: event.originalPolicy,
      sourceFile: event.sourceFile,
      lineNumber: event.lineNumber,
      disposition: event.disposition,
      at: Date.now()
    });
  });
})(window);
