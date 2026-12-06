FROM nginx:alpine

COPY index.html style.css script.js manifest.json sw.js gsap.min.js /usr/share/nginx/html/
COPY icons /usr/share/nginx/html/icons
COPY fonts /usr/share/nginx/html/fonts
COPY videos /usr/share/nginx/html/videos
COPY nginx.conf /etc/nginx/conf.d/default.conf
