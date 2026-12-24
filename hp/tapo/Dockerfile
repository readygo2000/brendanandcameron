FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir --disable-pip-version-check python-kasa==0.13.0 && python -c 'from kasa import Credentials, Discover; from kasa.exceptions import AuthenticationError'
COPY discover.py expected.json ./
RUN chmod 0644 discover.py expected.json
ENTRYPOINT ["python","-u","-B","/app/discover.py"]
