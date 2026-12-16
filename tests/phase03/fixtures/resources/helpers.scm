;; Original fixture, GPL-3.0-or-later like project code.
(define (record-fallback)
  (ly:message
    (string-append "PHASE03_FALLBACK="
      (ly:font-config-get-font-file "LilyForge Nonexistent Family 6a9c"))))
