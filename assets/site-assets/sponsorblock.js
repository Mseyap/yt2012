/*
=======
SponsorBlock auto-skip for yt2012
optional feature, enabled by the "sponsorblock" watch flag
(/yt2009_flags.htm -> /watch -> sponsorblock)

Uses SponsorBlock's public API through /sponsorblock on the backend
(hashed videoID prefix + categories + actionTypes=skip, then match by
videoID, like the SponsorBlock extension does).
=======
*/
(function() {
    "use strict";

    var CATEGORY_LABELS = {
        "sponsor": "sponsor",
        "selfpromo": "self-promotion",
        "interaction": "interaction reminder",
        "intro": "intro",
        "outro": "outro",
        "preview": "preview/recap",
        "hook": "hook",
        "filler": "filler tangent",
        "music_offtopic": "non-music section"
    }
    var CATEGORY_COLORS = {
        "sponsor": "#00d400",
        "selfpromo": "#ffff00",
        "interaction": "#cc00ff",
        "intro": "#00ffff",
        "outro": "#0202ed",
        "preview": "#008fd6",
        "hook": "#a1e5ff",
        "filler": "#7300ff",
        "music_offtopic": "#ff9900"
    }

    var ALL_CATEGORIES = [
        "sponsor", "selfpromo", "interaction", "intro", "outro",
        "preview", "hook", "filler", "music_offtopic"
    ]

    function sponsorBlockEnabled() {
        var match = document.cookie.match(/(?:^|;\s*)watch_flags=([^;]*)/)
        if(!match) return false
        var flags = decodeURIComponent(match[1]).split(":")
        return flags.indexOf("sponsorblock") !== -1
    }

    function getSelectedCategories() {
        // watch flags are stored as sponsorblock_<category> in watch_flags
        var selected = ALL_CATEGORIES.filter(function(category) {
            return document.cookie.indexOf("sponsorblock_" + category) !== -1
        })
        return selected.length ? selected : ALL_CATEGORIES.slice()
    }

    function getVideoId() {
        try {
            var params = new URLSearchParams(location.search)
            var v = params.get("v")
            if(v && v.length >= 11) return v.substring(0, 11)
        }
        catch(error) {}
        var embed = location.pathname.match(/\/embed\/([a-zA-Z0-9_-]{11})/)
        if(embed) return embed[1]
        var meta = document.querySelector('meta[itemprop="videoId"]')
        if(meta && meta.getAttribute("content")) {
            return meta.getAttribute("content").substring(0, 11)
        }
        return null
    }

    function start() {
        if(!sponsorBlockEnabled()) return

        var video = document.querySelector("video")
        if(!video) return

        var videoId = getVideoId()
        if(!videoId) return

        var segments = []
        var progressLayer = null
        var noticeEl = null
        var noticeTimer = null

        function showNotice(text) {
            if(!noticeEl) {
                noticeEl = document.createElement("div")
                noticeEl.className = "sponsorblock-notice"
                noticeEl.style.cssText = [
                    "position:absolute",
                    "left:10px",
                    "bottom:62px",
                    "padding:5px 9px",
                    "background:rgba(0,0,0,0.8)",
                    "color:#fff",
                    "font:12px Arial,sans-serif",
                    "border-radius:2px",
                    "z-index:30",
                    "pointer-events:none",
                    "opacity:0",
                    "transition:opacity 0.3s"
                ].join(";")
                var host = document.querySelector(".flash-player")
                if(!host || window.getComputedStyle(host).position === "static") {
                    host = document.body
                    noticeEl.style.position = "fixed"
                    noticeEl.style.left = "20px"
                    noticeEl.style.bottom = "80px"
                }
                host.appendChild(noticeEl)
            }
            noticeEl.textContent = text
            noticeEl.style.opacity = "1"
            clearTimeout(noticeTimer)
            noticeTimer = setTimeout(function() {
                noticeEl.style.opacity = "0"
            }, 2500)
        }

        function renderProgressSegments() {
            if(!segments.length
            || !isFinite(video.duration) || video.duration <= 0) return

            var container = document.querySelector(".progress_container")
            if(!container) return
            if(!progressLayer) {
                progressLayer = document.createElement("div")
                progressLayer.className = "sponsorblock-progress"
                progressLayer.style.cssText = [
                    "position:absolute",
                    "left:0",
                    "top:0",
                    "width:100%",
                    "height:100%",
                    "overflow:hidden",
                    "pointer-events:none",
                    "z-index:1"
                ].join(";")
                var elapsed = container.querySelector(".elapsed")
                if(elapsed) {
                    container.insertBefore(progressLayer, elapsed)
                } else {
                    container.appendChild(progressLayer)
                }
            }
            progressLayer.innerHTML = ""

            segments.forEach(function(segment) {
                var left = Math.max(0, Math.min(100,
                    (segment.start / video.duration) * 100
                ))
                var right = Math.max(0, Math.min(100,
                    (segment.end / video.duration) * 100
                ))
                if(right <= left) return
                var bar = document.createElement("div")
                bar.style.cssText = [
                    "position:absolute",
                    "top:0",
                    "height:100%",
                    "left:" + left + "%",
                    "width:" + (right - left) + "%",
                    "background:" + (CATEGORY_COLORS[segment.category]
                                     || CATEGORY_COLORS.sponsor),
                    "opacity:0.85"
                ].join(";")
                progressLayer.appendChild(bar)
            })
        }

        function skipCheck() {
            if(!segments.length || video.seeking) return
            var t = video.currentTime
            if(!isFinite(t)) return

            for(var i = 0; i < segments.length; i++) {
                var segment = segments[i]
                if(t >= segment.start - 0.02 && t < segment.end - 0.08) {
                    var now = Date.now()
                    if(segment._lastSkip && now - segment._lastSkip < 1000) {
                        continue
                    }
                    segment._lastSkip = now
                    try {
                        video.currentTime = segment.end + 0.01
                    }
                    catch(error) {}
                    showNotice(
                        (CATEGORY_LABELS[segment.category]
                         || segment.category) + " skipped"
                    )
                    return
                }
            }
        }

        fetch("/sponsorblock?video_id=" + encodeURIComponent(videoId)
            + "&categories=" + encodeURIComponent(
                getSelectedCategories().join(",")
            ), {
            "credentials": "same-origin"
        }).then(function(r) {
            return r.ok ? r.json() : null
        }).then(function(data) {
            if(!data || !Array.isArray(data.segments)) return
            segments = data.segments
                .filter(function(s) {
                    return s
                        && isFinite(s.start)
                        && isFinite(s.end)
                        && s.end > s.start
                })
                .sort(function(a, b) {
                    return a.start - b.start
                })
            renderProgressSegments()
        }).catch(function() {})

        video.addEventListener("timeupdate", skipCheck)
        video.addEventListener("seeked", skipCheck)
        video.addEventListener("loadedmetadata", renderProgressSegments)
        video.addEventListener("durationchange", renderProgressSegments)
    }

    if(document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", function() {
            setTimeout(start, 300)
        })
    } else {
        setTimeout(start, 300)
    }
})();
