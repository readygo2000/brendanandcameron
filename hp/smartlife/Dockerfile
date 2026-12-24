FROM python:3.12-slim
RUN pip install --no-cache-dir --disable-pip-version-check tinytuya==1.22.0
COPY discover.py /discover.py
RUN chmod 644 /discover.py
WORKDIR /tmp
ENTRYPOINT ["python","-B","-u","/discover.py"]
