/*
=======
video helpers for yt2009templates
(require("./yt2009videohelpers")).
yt2009html is required lazily to avoid a circular dependency
(yt2009html -> yt2009templates -> yt2009videohelpers -> yt2009html).
=======
*/
module.exports = {
    "get_video_description": function(id) {
        return require("./yt2009html").get_video_description(id);
    }
}
