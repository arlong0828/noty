FROM php:8.3-apache

RUN docker-php-ext-install pdo_mysql mysqli
RUN a2enmod proxy proxy_http

RUN printf '%s\n' \
    'ServerName localhost' \
    'ProxyPass /analysis-api/ http://flask:5001/' \
    'ProxyPassReverse /analysis-api/ http://flask:5001/' \
    > /etc/apache2/conf-available/noty-analysis.conf \
    && a2enconf noty-analysis

WORKDIR /var/www/html
COPY . .

EXPOSE 80
