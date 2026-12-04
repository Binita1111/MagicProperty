# Run with:  gunicorn config.wsgi:application -c gunicorn.conf.py
import multiprocessing

bind = "127.0.0.1:8000"          # Nginx forwards public traffic here
workers = max(2, multiprocessing.cpu_count() * 2 + 1)
timeout = 30
accesslog = "-"
errorlog = "-"
