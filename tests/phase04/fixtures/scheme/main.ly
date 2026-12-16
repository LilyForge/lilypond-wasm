\version "2.26.0"
twice = #(define-music-function (m) (ly:music?) #{ #m #m #})
\score { \twice { c'4^\markup \bold "Test" d' e' f' } \layout {} \midi {} }
